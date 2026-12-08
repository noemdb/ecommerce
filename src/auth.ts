import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { loginSchema } from "@/lib/validators/auth";
import { phoneDigitsSchema } from "@/lib/validators/utils";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { isSessionRevoked } from "@/lib/security/session-revocation";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 días
const SESSION_REVALIDATE_INTERVAL_MS = 5 * 60 * 1000; // 5 minutos

const authSecret = process.env.AUTH_SECRET;
if (!authSecret || authSecret.length < 32) {
  throw new Error(
    "AUTH_SECRET is required and must be at least 32 characters long. Generate one with: openssl rand -base64 32"
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: authSecret,
  trustHost: true,
  providers: [
    // Provider Único: Staff o Clientes
    Credentials({
      id: "credentials",
      name: "Login",
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;
        const ip = await getClientIp();
        const limit = await checkRateLimit(
          "authLogin",
          `ip:${ip}:${email.toLowerCase()}`
        );
        if (!limit.allowed) return null;

        // 1. Intentar como Staff
        const user = await prisma.user.findUnique({
          where: { email }
        });

        if (user && user.password && user.isActive) {
          const passwordsMatch = await bcrypt.compare(password, user.password);
          if (passwordsMatch) {
            return {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
            };
          }
        }

        // 2. Intentar como Cliente
        const customer = await prisma.customer.findUnique({ 
          where: { email } 
        });

        if (customer && customer.password && !customer.isBlocked) {
          const passwordsMatch = await bcrypt.compare(password, customer.password);
          if (passwordsMatch) {
            return {
              id: customer.id,
              name: customer.name,
              email: customer.email,
              role: "CUSTOMER",
            };
          }
        }

        return null;
      },
    }),
    // Provider 3: WhatsApp OTP Auth
    Credentials({
      id: "whatsapp-otp",
      name: "WhatsApp OTP",
      credentials: {
        phone: { label: "Phone", type: "text" },
        pin: { label: "PIN", type: "text" }
      },
      async authorize(credentials) {
        if (!credentials?.phone || !credentials?.pin) return null;

        const parsedPhone = phoneDigitsSchema.safeParse(credentials.phone);
        if (!parsedPhone.success) return null;

        const cleanPhone = parsedPhone.data;
        const pin = String(credentials.pin).trim();
        if (!pin) return null;

        const customer = await prisma.customer.findFirst({
          where: { phone: { endsWith: cleanPhone }, isBlocked: false }
        });

        if (!customer) return null;

        const token = await prisma.oTPToken.findFirst({
          where: { customerId: customer.id, expiresAt: { gt: new Date() }, used: false }
        });

        if (!token) return null;

        const isValid = await bcrypt.compare(pin, token.pinHash);
        
        if (isValid) {
          // Actualizamos a verificado
          await prisma.customer.update({
            where: { id: customer.id },
            data: { phoneVerified: true }
          });
          
          await prisma.oTPToken.update({
            where: { id: token.id },
            data: { used: true }
          });

          return {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            role: "CUSTOMER",
          };
        }

        return null;
      }
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      const now = Date.now();

      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
        token.issuedAtMs = now;
        token.checkedAt = now;
        // Cuando es CUSTOMER, id === customerId del registro Customer
        if ((user as any).role === "CUSTOMER") {
          token.customerId = user.id;
        }
        return token;
      }

      if (!token.id || !token.role) return null;

      // 1. Revocación instantánea vía Redis (si está configurado)
      const issuedAtMs =
        typeof token.issuedAtMs === "number" ? token.issuedAtMs : 0;
      if (await isSessionRevoked(String(token.id), issuedAtMs)) {
        return null;
      }

      // 2. Revalidación periódica contra DB (cada 5 min o en trigger "update")
      const lastChecked =
        typeof token.checkedAt === "number" ? token.checkedAt : 0;
      if (
        trigger === "update" ||
        now - lastChecked >= SESSION_REVALIDATE_INTERVAL_MS
      ) {
        try {
          if (token.role === "CUSTOMER") {
            const customer = await prisma.customer.findUnique({
              where: { id: String(token.id) },
              select: { isBlocked: true },
            });
            if (!customer || customer.isBlocked) return null;
          } else {
            const dbUser = await prisma.user.findUnique({
              where: { id: String(token.id) },
              select: { isActive: true, role: true },
            });
            if (!dbUser || !dbUser.isActive) return null;
            token.role = dbUser.role;
          }
          token.checkedAt = now;
        } catch (error) {
          console.error("[AUTH_JWT_REVALIDATE_ERROR]", error);
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as any;
        if (token.customerId) {
          session.user.customerId = token.customerId as string;
        }
      }
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      if ((user as any).role === "CUSTOMER") {
        await prisma.customerAction.create({
          data: {
            customerId: user.id as string,
            action: "LOGIN",
            description: "Sesión iniciada",
          },
        });
      }
    },
    async signOut(message) {
      // En Auth.js v5, message contiene { session, token }
      const token = (message as any).token;
      if (token && token.role === "CUSTOMER") {
        await prisma.customerAction.create({
          data: {
            customerId: token.id as string,
            action: "LOGOUT",
            description: "Sesión cerrada",
          },
        });
      }
    },
  },
  pages: {
    signIn: "/login",
  },
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
});
