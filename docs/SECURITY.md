# SECURITY.md — Ecommerce Premium

> Estado real de seguridad auditado contra el código implementado (`src/auth.ts`, `src/proxy.ts`, `src/lib/rbac.ts`, `src/lib/uploadthing.ts`, `src/lib/lms/*`, `src/app/api/*`).

## Gestión de secretos
- **Dónde viven las credenciales:** Variables de entorno (`.env` en desarrollo local, secretos de entorno en Vercel en producción), validadas en [src/lib/env.ts](file:///home/nuser/code/ecommerce/src/lib/env.ts).
- **Checklist actual:**
  - [x] `.env` está en `.gitignore` (con excepción `!.env.example`).
  - [x] Existe [.env.example](file:///home/nuser/code/ecommerce/.env.example) sin valores reales.
  - [x] `src/auth.ts` exige `AUTH_SECRET` (mín. 32 caracteres) sin fallback hardcodeado.

## Autenticación
- **Estrategia:** Auth.js v5 (`next-auth@5.0.0-beta.25`) con sesiones **JWT** (`strategy: "jwt"`, `trustHost: true`).
- **Providers (`src/auth.ts`):**
  1. `credentials`: valida primero contra `User` (`isActive: true`) y luego contra `Customer` (`isBlocked: false`).
  2. `whatsapp-otp`: valida PIN de 6 dígitos (`crypto.randomInt`) hasheado con `bcryptjs` (cost 10) en `OTPToken`, con expiración de **10 minutos** y uso único (`used: true`).
- **Auditoría de sesión:** Los eventos `signIn` y `signOut` registran `LOGIN` / `LOGOUT` en `CustomerAction` para clientes.
- **Protección de rutas (`src/proxy.ts`):**
  - `/admin/*` (excepto `/login`): requiere sesión con `role === "ADMIN" || role === "STAFF"`.
  - `/cuenta/*`: requiere sesión con `role === "CUSTOMER"`.

## Autorización — Matriz RBAC
Definida en [src/lib/rbac.ts](file:///home/nuser/code/ecommerce/src/lib/rbac.ts) (`ROLE_PERMISSIONS`) y reforzada en `src/lib/lms/access-guard.ts`:

| Rol | Recurso / Permiso | Crear | Leer | Actualizar | Eliminar |
|---|---|---|---|---|---|
| `ADMIN` | Órdenes (`orders:read`, `orders:write`) | — | Sí | Sí | — |
| `ADMIN` | Productos (`products:read`, `products:write`) | Sí | Sí | Sí | Sí |
| `ADMIN` | Categorías (`categories:write`) | Sí | Sí | Sí | Sí |
| `ADMIN` | Proveedores (`suppliers:write`) | Sí | Sí | Sí | Sí |
| `ADMIN` | Inventario (`inventory:write`) | Sí | Sí | Sí | — |
| `ADMIN` | Reseñas (`reviews:moderate`) | — | Sí | Sí | — |
| `ADMIN` | Clientes y purga GDPR (`customers:write`) | — | Sí | Sí | Sí (purga) |
| `ADMIN` | Usuarios staff (`users:manage`) | Sí | Sí | Sí | Sí |
| `ADMIN` | Configuración / Nosotros / Backup (`settings:write`) | Sí | Sí | Sí | Sí |
| `ADMIN` | Métricas (`metrics:view`) | — | Sí | — | — |
| `ADMIN` | LMS Cursos, módulos, lecciones, recursos privados | Sí | Sí | Sí | Sí |
| `STAFF` | Órdenes (`orders:read`, `orders:write`) | — | Sí | Sí | — |
| `STAFF` | Productos (`products:read`) | No | Sí | No | No |
| `STAFF` | Inventario (`inventory:write`) | Sí | Sí | Sí | No |
| `STAFF` | Reseñas (`reviews:moderate`) | No | Sí | Sí | No |
| `CUSTOMER` | Portal `/cuenta` (`account:read`) | — | Propio | Propio | Solicitud GDPR |
| `CUSTOMER` | Cursos y recursos LMS (`requireCourseEnrollment`) | No | Solo matriculados | Progreso propio | No |

## Protección de recursos multimedia (LMS)
- Los archivos de lecciones (`lessonResourceUploader`) y miniaturas (`courseThumbnailUploader`) se suben con `acl: "private"` y verificación estricta `session.user.role === "ADMIN"`.
- En DB solo se guarda `fileKey` (nunca `fileUrl` pública).
- El consumo genera una URL firmada efímera vía `utapi.generateSignedURL(fileKey, { expiresIn: 300 })` (5 minutos) únicamente tras verificar `CourseEnrollment` en servidor.

## Validación y sanitización de inputs
- **Dónde se valida:** Cliente (`react-hook-form` + Zod) y servidor (`safeParse` en Server Actions y Route Handlers).
- **Sanitización HTML:** Dependencia `sanitize-html` instalada para contenido enriquecido (lecciones LMS y campos `HTML` de `Nosotros`).
- **ORM:** Prisma queries parametrizadas (protección nativa contra SQL injection).

## Rate limiting
Centralizado en [src/lib/security/rate-limit.ts](file:///home/nuser/code/ecommerce/src/lib/security/rate-limit.ts) con `@upstash/ratelimit` (sliding window):

| Política / Endpoint | Límite | Ventana | Acción al exceder |
|---|---|---|---|
| `authLogin` (`src/auth.ts` `credentials`) | 10 intentos por `ip + email` | 15 min | Rechaza autenticación (`null`) |
| `authRegister` (`registerCustomerAction`) | 5 registros por IP | 1 hora | Error de cuota |
| `whatsappOtp` (`POST /api/auth/whatsapp/send-otp`) | 5 req por IP y por teléfono | 1 hora | HTTP `429` |
| `checkoutOrder` (`createOrderAction`) | 10 órdenes por IP | 15 min | Error de cuota |
| `receiptUpload` (`receiptImage` UploadThing) | 15 subidas por IP | 1 hora | `UploadThingError` |
| `reviewCreate` (`addReviewAction`) | 5 reseñas por cliente | 1 hora | Error de cuota |

## Otros controles
- [x] Validación de variables de entorno al inicio (`src/lib/env.ts`) y `AUTH_SECRET` obligatorio en `src/auth.ts`.
- [x] Contraseñas y OTP hasheados con `bcryptjs`.
- [x] Uploaders administrativos en `src/lib/uploadthing.ts` protegidos con `requireAdminUpload()` (`ADMIN`).
- [x] Protección de archivos privados del LMS con ACL privada + URLs firmadas (TTL 300s).
- [x] Precios, totales y stock de checkout recalculados y descontados atómicamente en servidor (`createOrderAction`).
- [x] `.env.example` sin secretos reales.
- [x] Headers HTTP de seguridad configurados en `next.config.ts` (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` en prod, `Content-Security-Policy-Report-Only`).
- [x] Firma HMAC `X-Hub-Signature-256` validada en `POST /api/webhooks/whatsapp` (`verifyWhatsAppSignature` con `timingSafeEqual`).
- [x] Revocación híbrida de sesiones JWT (`maxAge: 7d`, revalidación DB cada 5 min + blacklist instantánea en Redis al desactivar/purgar cuentas — ver `ADR-013`).

## Amenazas / hallazgos detectados en el código actual
| Hallazgo / Amenaza | Severidad | Estado / Mitigación |
|---|---|---|
| Fallback hardcodeado de `AUTH_SECRET` en `src/auth.ts` | **Alta** | ✅ Resuelto — exige `AUTH_SECRET` (≥ 32 chars) y se creó `.env.example`. |
| Uploaders admin sin verificación `auth()` en `src/lib/uploadthing.ts` | **Alta** | ✅ Resuelto — `requireAdminUpload()` aplicado a todos los endpoints admin (`receiptImage` permanece público con rate limit). |
| `createOrderAction` confiaba en `item.price` y descontaba stock sin chequeo | **Alta** | ✅ Resuelto — precios/totales recalculados desde Prisma y descuento atómico condicional (`stock >= quantity`). |
| Regex `/\\D/g` y falta de normalización en WhatsApp OTP | **Media** | ✅ Resuelto — `phoneDigitsSchema` (`/\D/g`, 7–15 dígitos) compartido entre `send-otp` y `src/auth.ts`, bloqueando cuentas `isBlocked`. |
| Webhook `POST /api/webhooks/whatsapp` sin firma HMAC de Meta | **Media** | ✅ Resuelto — `verifyWhatsAppSignature` valida `x-hub-signature-256` con `WHATSAPP_APP_SECRET`. |
| Falta de rate limiting en login, registro, checkout, reseñas y recibos | **Media** | ✅ Resuelto — módulo `src/lib/security/rate-limit.ts` aplicado a los 6 flujos públicos/sensibles. |
| Sesiones JWT válidas tras bloqueo/desactivación de cuenta | **Media** | ✅ Resuelto — `session.maxAge = 7d`, revalidación cada 5 min en `jwt` callback y revocación Redis en `users.ts` / `customer-admin.ts`. |
| Promover `Content-Security-Policy-Report-Only` a `Content-Security-Policy` | **Baja** | 🔄 En observación — validar 48–72h en staging/prod antes de activar modo enforcement. |
