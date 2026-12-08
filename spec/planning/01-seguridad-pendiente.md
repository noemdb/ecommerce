# Plan 01 — Seguridad Pendiente (Prioridad P0)

**Objetivo:** Cerrar la superficie de ataque restante en endpoints públicos, cabeceras HTTP, abuso por fuerza bruta y vigencia de sesiones de usuarios bloqueados/desactivados.
**Dependencias:** Ninguna (recomendado tener Vitest listo de `03-calidad-testing-dx.md` para pruebas automatizadas).
**Riesgo operativo:** Bajo–Medio (CSP mal configurado puede bloquear scripts/imágenes de UploadThing o Google Analytics; mitigar con modo `Report-Only` inicial).

---

## 1. Validación criptográfica HMAC en Webhook de WhatsApp

### Problema actual
[src/app/api/webhooks/whatsapp/route.ts](file:///home/nuser/code/ecommerce/src/app/api/webhooks/whatsapp/route.ts) lee `await req.json()` directamente en `POST` sin autenticar el origen. Cualquier actor externo puede inyectar payloads falsificados que disparen lógica futura o saturen logs.

### Diseño técnico
- **Variable de entorno nueva:** `WHATSAPP_APP_SECRET` (opcional en dev, obligatoria en prod si `WHATSAPP_API_TOKEN` está presente) registrada en [src/lib/env.ts](file:///home/nuser/code/ecommerce/src/lib/env.ts) y `.env.example`.
- **Helper dedicado:** `src/lib/security/whatsapp-signature.ts`
  - Lee el body crudo (`const rawBody = await req.text()`) **antes** de `JSON.parse`.
  - Extrae la cabecera `x-hub-signature-256` (formato `sha256=<hex>`).
  - Calcula `crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")`.
  - Compara usando `crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))` (verificando igual longitud antes para evitar `RangeError`).
- **Comportamiento en fallo:** Responder `401 Unauthorized` sin revelar detalles internos y loguear evento estructurado `WEBHOOK_INVALID_SIGNATURE`.

### Archivos afectados
- `src/lib/security/whatsapp-signature.ts` (nuevo)
- `src/app/api/webhooks/whatsapp/route.ts` (modificar `POST`)
- `src/lib/env.ts` y `.env.example` (agregar `WHATSAPP_APP_SECRET`)

### Criterios de aceptación
- Payload firmado válidamente → `200 EVENT_RECEIVED`.
- Sin cabecera o firma alterada en 1 byte → `401`.
- Comparación en tiempo constante verificada por test unitario.

---

## 2. Headers de Seguridad HTTP y CSP en `next.config.ts`

### Problema actual
[next.config.ts](file:///home/nuser/code/ecommerce/next.config.ts) no define `headers()`, dejando la app sin protección contra clickjacking, MIME sniffing ni política explícita de orígenes (CSP).

### Diseño técnico
Agregar `async headers()` en `next.config.ts` aplicando a `source: "/(.*)"`:

| Header | Valor | Propósito |
|---|---|---|
| `X-Frame-Options` | `DENY` | Prevenir clickjacking (evaluar `SAMEORIGIN` solo si el visor PDF LMS usa `<iframe>`). |
| `X-Content-Type-Options` | `nosniff` | Evitar MIME type sniffing. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | No filtrar tokens/paths en URLs salientes. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Desactivar APIs de navegador innecesarias. |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Solo en `NODE_ENV === "production"`. |
| `Content-Security-Policy-Report-Only` → `Content-Security-Policy` | Whitelist explícita | Permitir `self`, UploadThing (`utfs.io`, `*.ufs.sh`, `*.uploadthing.com`), Google Analytics (si `googleAnalyticsId`), `images.unsplash.com`, `placehold.co`, `blob:`/`data:` para previews PDF/imagen. |

> **Estrategia de rollout (Staff Engineer):** Desplegar primero con `Content-Security-Policy-Report-Only` durante 48–72h en staging/prod revisando consola del navegador en Checkout, Admin (UploadThing + Recharts) y Aula LMS (PDF/Video); luego promover a `Content-Security-Policy` en modo enforcement.

### Archivos afectados
- `next.config.ts`
- `docs/SECURITY.md` (marcar checkbox de headers)

---

## 3. Rate Limiting Transversal con Upstash Redis

### Problema actual
Solo `POST /api/auth/whatsapp/send-otp` usa `@upstash/ratelimit`. Endpoints públicos críticos (`credentials` login, `registerCustomerAction`, `createOrderAction`, `addReviewAction`, `receiptImage` en UploadThing) carecen de protección contra fuerza bruta, spam de órdenes o abuso de almacenamiento.

### Diseño técnico
Crear un módulo centralizado `src/lib/security/rate-limit.ts` reutilizable desde Route Handlers, Server Actions y UploadThing middleware:

- **Detección resiliente de entorno:** Si `UPSTASH_REDIS_REST_URL` o `UPSTASH_REDIS_REST_TOKEN` no existen en `development`, operar en modo no-op con warning único; en `production`, fallar cerrado o loguear alerta crítica.
- **Políticas por tier (`Ratelimit.slidingWindow`):**

| Política | Identificador | Límite | Ventana | Uso |
|---|---|---|---|---|
| `authLogin` | `ip + email` | 10 intentos | 15 min | `src/auth.ts` (`credentials`) |
| `authRegister` | `ip` | 5 registros | 1 hora | `registerCustomerAction` |
| `whatsappOtp` | `ip` y `phone` | 5 req | 1 hora | `POST /api/auth/whatsapp/send-otp` |
| `checkoutOrder` | `ip` | 10 órdenes | 15 min | `createOrderAction` |
| `receiptUpload` | `ip` | 15 subidas | 1 hora | `receiptImage` en `src/lib/uploadthing.ts` |
| `reviewCreate` | `customerId` | 5 reseñas | 1 hora | `addReviewAction` |

- **Helper de IP confiable:** `getClientIp()` leyendo `headers()` (`x-forwarded-for` primer salto, fallback `x-real-ip`, fallback `"127.0.0.1"`).

### Archivos afectados
- `src/lib/security/rate-limit.ts` (nuevo)
- `src/app/api/auth/whatsapp/send-otp/route.ts` (migrar al helper centralizado)
- `src/auth.ts` (aplicar `authLogin` en `credentials`)
- `src/actions/customer-auth.ts`, `src/actions/checkout.ts`, `src/actions/customer-review.ts`
- `src/lib/uploadthing.ts` (aplicar `receiptUpload` en `receiptImage.middleware`)

---

## 4. Revocación Efectiva de Sesiones JWT (Cuentas Bloqueadas / Desactivadas)

### Problema actual
Auth.js v5 usa `strategy: "jwt"` con duración por defecto de 30 días. Si un `ADMIN` bloquea un `Customer` (`isBlocked = true`), ejecuta purga GDPR o desactiva un `User` (`isActive = false`), el usuario conserva acceso a `/cuenta`, `/admin` y recursos LMS hasta que el JWT expire.

### Diseño técnico (Trade-off analizado)
- **Opción A (descartada):** Migrar a sesiones en DB (`strategy: "database"`). Auth.js `Credentials` provider no soporta sesiones DB nativas sin hacks complejos y añade 1 query a Neon por cada navegación.
- **Opción B (seleccionada):** **Revalidación periódica en callback `jwt` + TTL acortado + verificación estricta en mutaciones críticas.**
  1. Configurar `session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 }` (7 días) en [src/auth.ts](file:///home/nuser/code/ecommerce/src/auth.ts).
  2. Guardar `token.checkedAt = Date.now()` en el JWT.
  3. En el callback `jwt`, si han pasado más de **5 minutos** (`300_000 ms`) desde `token.checkedAt` (o en trigger `"update"`):
     - Si `role === "CUSTOMER"`: consultar `prisma.customer.findUnique({ where: { id }, select: { isBlocked: true } })`. Si no existe o `isBlocked === true`, retornar `null` (invalida la sesión).
     - Si `role === "ADMIN" || role === "STAFF"`: consultar `prisma.user.findUnique({ where: { id }, select: { isActive: true, role: true } })`. Si no existe o `!isActive`, retornar `null`; además sincronizar `token.role = user.role` por si fue degradado de `ADMIN` a `STAFF`.
  4. En guards de alta sensibilidad (`requirePermission`, `requireCourseEnrollment`, `requireAdminUpload`), la revalidación inmediata se puede complementar con caché Redis de blacklist (`revoked_user:<id>` con TTL = `maxAge`) al bloquear/desactivar un usuario desde `/admin/usuarios` o `/admin/clientes` para revocación **instantánea (0 segundos)**.

### Archivos afectados
- `src/auth.ts` (`session.maxAge` + callback `jwt`)
- `src/lib/security/session-revocation.ts` (nuevo — Redis blacklist opcional con fallback a DB check)
- `src/actions/users.ts` y `src/actions/customer-admin.ts` (marcar usuario en blacklist al desactivar/bloquear/purgar)

---

## Plan de verificación (Track 01)
1. **Unit tests (Vitest):**
   - `whatsapp-signature.test.ts`: firma válida, inválida, longitud distinta, header ausente.
   - `rate-limit.test.ts`: mock de Upstash verificando respuesta de rechazo al superar cuota.
2. **Verificación manual / curl:**
   - `curl -I http://localhost:3000` verificando headers de seguridad.
   - Bloquear un `Customer` en `/admin/clientes` y comprobar que su siguiente petición en `/cuenta` redirige a `/login`.
3. **ADR:** Registrar decisión de revocación JWT híbrida (Opción B) como `ADR-013` en [docs/DECISIONS.md](file:///home/nuser/code/ecommerce/docs/DECISIONS.md).
