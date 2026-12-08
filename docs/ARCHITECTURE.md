# ARCHITECTURE.md — Ecommerce Premium

> Documentado contra el código fuente actual (`next@16.2.0`, `react@19.2.0`, `prisma@5.22.0`).

## Stack tecnológico
| Capa | Tecnología | Motivo de la elección (ver `DECISIONS.md`) |
|---|---|---|
| Frontend / Framework | Next.js 16.2 (App Router, React 19.2, React Compiler, Turbopack) | SSR/RSC, Server Actions tipadas y despliegue unificado. |
| Estilos y UI | Tailwind CSS v4, shadcn/ui (Radix UI), Framer Motion, Lucide, Recharts, `@dnd-kit` | Sistema de componentes accesible, drag-and-drop para reordenar módulos/secciones y gráficas en admin. |
| Estado en cliente | Zustand v5 (`persist` en `localStorage`) | Carrito de compras ligero (`src/store/cart.ts`) sin boilerplate. |
| Formularios y Validación | React Hook Form + Zod v3 (`@hookform/resolvers`) | Validación compartida cliente/servidor y contratos tipados. |
| Backend / API | Next.js Server Actions (`src/actions/*`) + Route Handlers (`src/app/api/*`) | Mutaciones directas desde formularios RSC/Client; Route Handlers solo para integraciones HTTP (Auth, UploadThing, CSV, WhatsApp). |
| Base de datos | PostgreSQL en Neon (`@neondatabase/serverless` + `@prisma/adapter-neon` + Prisma 5.22) | Conexión serverless vía WebSockets (`ws`) y migraciones declarativas. |
| Auth | Auth.js / NextAuth v5 beta (`next-auth@5.0.0-beta.25`), estrategia JWT | Soporte multi-rol (`ADMIN`, `STAFF`, `CUSTOMER`) y múltiples providers (`credentials`, `whatsapp-otp`). |
| Archivos y Multimedia | UploadThing v7 (`uploadthing`, `@uploadthing/react`) | Subida directa de imágenes/PDFs y ACL privada con URLs firmadas temporales para el LMS. |
| Email | Resend + `@react-email/components` | Correos transaccionales (pedidos, verificación, reset password, matrícula LMS). |
| Rate Limiting | Upstash Redis (`@upstash/redis`, `@upstash/ratelimit`) | Ventana deslizante serverless para envío de OTP por WhatsApp. |
| Internacionalización | `next-intl` v3 (`es`, `en`) | Rutas localizadas `/[locale]/...` configuradas en `src/proxy.ts` y `next.config.ts`. |
| PDFs | `@react-pdf/renderer` | Generación de certificados de curso (`src/lib/lms/certificate.tsx`). |
| Hosting / Deploy | Vercel (`vercel.json`) | Integración nativa con Next.js y Neon. |

## Diagrama de componentes
```mermaid
graph TD
    Client["Cliente / Navegador (Next.js App Router + Zustand)"] --> Proxy["src/proxy.ts (next-intl + Auth Guard)"]
    Proxy --> Public["/(public) Catálogo, Checkout, Nosotros"]
    Proxy --> Cuenta["/cuenta Portal Cliente + LMS"]
    Proxy --> Admin["/admin Panel Administrativo + LMS"]
    Proxy --> API["/api/* (NextAuth, UploadThing, Export CSV, WhatsApp)"]

    Public --> Actions["Server Actions (src/actions/*)"]
    Cuenta --> Actions
    Admin --> Actions

    Actions --> RBAC["RBAC & Access Guards (src/lib/rbac.ts, src/lib/lms/access-guard.ts)"]
    Actions --> Prisma["Prisma Client + Neon Adapter (src/lib/prisma.ts)"]
    API --> Prisma
    Prisma --> Neon[(Neon PostgreSQL)]

    Actions --> Resend["Resend (Emails transaccionales)"]
    Actions --> UT["UploadThing (Público + ACL Privada / Signed URLs)"]
    API --> UT
    API --> Upstash[(Upstash Redis Rate Limit)]
    API --> Meta["Meta Graph API (WhatsApp OTP / Webhook)"]
```

## Componentes clave

### Frontend
- **Estructura de carpetas:**
  - `src/app/[locale]/(public)/`: Tienda pública (`page.tsx`, `producto/[slug]`, `checkout`, `nosotros`, `login`, `registro`, páginas legales).
  - `src/app/[locale]/cuenta/`: Portal del cliente (`pedidos`, `perfil`, `bitacora`, `zona-riesgo`, `cursos/[courseSlug]/[lessonSlug]`).
  - `src/app/[locale]/admin/`: Panel de administración (`ordenes`, `productos`, `categorias`, `proveedores`, `inventario`, `clientes`, `resenas`, `prompts`, `usuarios`, `metricas`, `site-config`, `nosotros`, `backup`, `manual`, `lms/*`).
  - `src/components/`: Agrupado por dominio (`admin`, `auth`, `cart`, `catalog`, `checkout`, `cuenta`, `layout`, `lms`, `nosotros`, `providers`, `shared`, `ui`).
- **Manejo de estado:** Server Components para lectura de datos; `useCartStore` (`src/store/cart.ts`, clave `ecommerce-cart`) para el carrito; estado local de React para filtros y formularios.
- **Manejo de formularios / validación:** `react-hook-form` + `zod` (`src/lib/validators/*`, `src/lib/lms/schemas/lms.schemas.ts`, `src/lib/site-config/site-config-schema.ts`).

### Auth (Autenticación)
- **Estrategia:** Auth.js v5 (`src/auth.ts`) con sesiones **JWT** (`session: { strategy: "jwt" }`).
- **Providers:**
  1. `credentials`: autentica primero contra `User` (`ADMIN`/`STAFF` activos) y luego contra `Customer` (no bloqueados) usando `bcryptjs`.
  2. `whatsapp-otp`: valida `phone` + `pin` de 6 dígitos contra `OTPToken` con `bcrypt.compare`, marca `phoneVerified = true` y `OTPToken.used = true`.
- **Protección de rutas:** `src/proxy.ts` (convención Next.js 16) intercepta `/admin/*` (solo `ADMIN`/`STAFF`) y `/cuenta/*` (solo `CUSTOMER`), además de resolver el locale con `next-intl`.
- Ver matriz de roles y permisos completa en [SECURITY.md](file:///home/nuser/code/ecommerce/docs/SECURITY.md).

### API
- **Estilo:** Mayoritariamente **Server Actions** (`src/actions/*.ts`, `src/actions/lms/*.ts`, `src/app/[locale]/admin/site-config/actions.ts`) + **5 Route Handlers** en `src/app/api/`.
- **Contratos de retorno:**
  - E-commerce base: `ActionResult` (`{ success, message?, error?, fieldErrors?, data? }`) en `src/types/actions.ts`.
  - LMS: `LmsActionResult<T>` (`{ ok: true; data: T } | { ok: false; error: string }`).
- Detalle completo en [API.md](file:///home/nuser/code/ecommerce/docs/API.md).

### Database
- **Motor:** PostgreSQL (Neon Serverless) con `PrismaNeon` (`src/lib/prisma.ts`) y `previewFeatures = ["driverAdapters"]`.
- **Migraciones:** Prisma Migrate (`prisma/migrations/`), ejecutadas automáticamente en build (`npx prisma generate && npx prisma migrate deploy && next build`).
- Esquema detallado en [DATABASE.md](file:///home/nuser/code/ecommerce/docs/DATABASE.md).

### UI/UX
- **Sistema de diseño:** shadcn/ui + Tailwind CSS v4 + tema visual personalizable en tiempo real mediante `SiteConfig` (colores CSS, textos de hero/catálogo, toggles de secciones y tema claro/oscuro con `next-themes`).
- **i18n:** `next-intl` con alias manual en `next.config.ts` (`turbopack.resolveAlias["next-intl/config"]`) para compatibilidad con Turbopack estable de Next.js 16.2.

## Flujo de datos típico
1. **Compra y matrícula automática:** Cliente agrega ítems al `useCartStore` → sube comprobante vía UploadThing (`receiptImage`) → envía formulario a `createOrderAction` → valida con `checkoutSchema` → transacción Prisma crea/actualiza `Customer`, crea `Order` (`PENDIENTE`), `OrderItem[]`, `OrderStatusHistory` y descuenta stock → envía email `OrderPending` vía Resend.
2. **Confirmación de orden:** `ADMIN`/`STAFF` llama a `updateOrderStatusAction` → transacción actualiza `Order.status` y registra `OrderStatusHistory` → si pasa a `CONFIRMADA` o `COMPLETADA`, ejecuta `autoEnrollCustomerToCourses(orderId)` para ítems `SERVICE` vinculados a un `Course`.
3. **Acceso a recurso LMS privado:** `CUSTOMER` solicita recurso vía `requestProtectedLessonResource` → `getProtectedResourceUrl` verifica matrícula en `CourseEnrollment` → genera URL firmada temporal de UploadThing (`expiresIn: 300s`).

## Entornos y variables de entorno
Definidas en `src/lib/env.ts` y usadas en `prisma/schema.prisma`, `src/auth.ts`, `src/app/api/auth/whatsapp/send-otp/route.ts`:

| Variable | Entorno | Descripción | ¿Sensible? |
|---|---|---|---|
| `DATABASE_URL` | dev / prod | Connection string pooled de Neon PostgreSQL | Sí |
| `DIRECT_URL` | dev / prod | Connection string directa para migraciones Prisma | Sí |
| `AUTH_SECRET` | dev / prod | Secreto JWT de NextAuth v5 (mín. 32 caracteres) | Sí |
| `RESEND_API_KEY` | dev / prod | API Key de Resend (`re_...`) | Sí |
| `EMAIL_FROM` | dev / prod | Remitente de correos transaccionales | No |
| `EMAIL_ADMIN` | dev / prod | Correo de notificaciones administrativas | No |
| `UPLOADTHING_TOKEN` | dev / prod | Token principal de UploadThing v7 | Sí |
| `UPLOADTHING_SECRET` | opcional | Secreto legacy UploadThing (`sk_...`) | Sí |
| `UPLOADTHING_APP_ID` | opcional | App ID de UploadThing | No |
| `UPSTASH_REDIS_REST_URL` | dev / prod | URL REST de Upstash Redis (rate limiting OTP) | Sí |
| `UPSTASH_REDIS_REST_TOKEN` | dev / prod | Token REST de Upstash Redis | Sí |
| `WHATSAPP_VERIFY_TOKEN` | opcional | Token de verificación del webhook de Meta | Sí |
| `WHATSAPP_API_TOKEN` | opcional | Bearer token de Meta Graph API v20.0 | Sí |
| `WHATSAPP_PHONE_NUMBER_ID` | opcional | ID de teléfono en Meta WhatsApp Business | No |
| `NEXT_PUBLIC_APP_URL` | dev / prod | URL pública base (default `http://localhost:3000`) | No |
| `NEXT_PUBLIC_APP_NAME` | dev / prod | Nombre público por defecto (`Tienda`) | No |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | dev / prod | Número de WhatsApp público | No |

## Restricciones de infraestructura conocidas
- **Límites de subida UploadThing:** imágenes `4MB`, PDFs de lección `2MB`, currículum `8MB`, descargables `64MB`, videos `512MB`.
- **Serverless cold starts / conexiones:** se mitiga con `@prisma/adapter-neon` y singleton de `PrismaClient` en `globalThis`.
- **Imágenes remotas permitidas (`next.config.ts`):** `utfs.io`, `*.ufs.sh`, `*.uploadthing.com`, `images.unsplash.com`, `placehold.co`.
