# DECISIONS.md — Ecommerce Premium

> Registro de Architecture Decision Records (ADRs) reconstruido a partir del código implementado, comentarios `ver ADR-XXX` en `prisma/schema.prisma`, `src/lib/lms/*`, `src/lib/uploadthing.ts`, `next.config.ts` y `README.md`.

---

## ADR-001 — Almacenar únicamente `fileKey` (nunca `fileUrl`) para recursos del LMS
**Fecha:** 2026-05-01
**Estado:** Aceptada

### Contexto
Los recursos de cursos (PDFs, videos, imágenes, descargables) son contenido de pago. Guardar URLs públicas directas en base de datos permite compartir o filtrar enlaces fuera del control de matrícula.

### Alternativas consideradas
| Opción | Pros | Contras |
|---|---|---|
| URL pública de UploadThing | Simple, sin llamadas extra al servir | Cualquiera con el enlace accede sin matrícula |
| `fileKey` + URL firmada efímera | Control de acceso por matrícula en cada solicitud | Requiere Server Action y TTL corto |

### Decisión
`LessonResource.fileKey`, `Course.thumbnailKey` y `CourseCertificate.certificateKey` almacenan exclusivamente el `fileKey` de UploadThing. El acceso se concede mediante `getProtectedResourceUrl` con URL firmada de 300 segundos (`RESOURCE_SIGNED_URL_TTL_SECONDS`).

### Consecuencias
Se garantiza control de acceso real sobre archivos de pago. Los visores en cliente deben manejar expiración de la URL firmada después de 5 minutos.

---

## ADR-003 — Matrícula LMS automática e idempotente al confirmar orden
**Fecha:** 2026-05-01
**Estado:** Aceptada

### Contexto
Un producto con `type: SERVICE` vinculado a un `courseId` debe otorgar acceso al curso cuando el pago por transferencia sea confirmado, sin riesgo de duplicar matrículas ni resetear el progreso si un administrador cambia el estado más de una vez.

### Decisión
`updateOrderStatusAction` invoca `autoEnrollCustomerToCourses(orderId)` al pasar una orden a `CONFIRMADA` o `COMPLETADA`, usando `prisma.courseEnrollment.upsert` con `update: {}` sobre la clave única `(customerId, courseId)`.

### Consecuencias
La matrícula es segura frente a reintentos. El envío de email de bienvenida (`sendEnrollmentEmail`) queda desacoplado y pendiente de activación en `src/actions/admin-order.ts:57`.

---

## ADR-004 — Progreso de curso desnormalizado en `CourseEnrollment.progress`
**Fecha:** 2026-05-01
**Estado:** Aceptada

### Contexto
Calcular el porcentaje de avance de cada estudiante haciendo agregaciones sobre `CourseLesson` y `LessonProgress` en cada carga del dashboard de alumno o analíticas admin penaliza el rendimiento.

### Decisión
Persistir `progress` (0–100) y `completedAt` directamente en `CourseEnrollment`, recalculándolos mediante `recalculateCourseProgress(customerId, courseId)` al completar lecciones o modificar lecciones publicadas.

### Consecuencias
Lecturas rápidas en `/cuenta/cursos` y `/admin/lms/analytics`. Cualquier operación que agregue o despublique lecciones debe invocar el recálculo para mantener consistencia.

---

## ADR-005 — ACL privada en UploadThing para uploaders LMS
**Fecha:** 2026-05-01
**Estado:** Aceptada

### Contexto
Complemento operativo del ADR-001: los archivos subidos al LMS no deben ser accesibles públicamente por defecto en el CDN de UploadThing.

### Decisión
`lessonResourceUploader` y `courseThumbnailUploader` en `src/lib/uploadthing.ts` exigen rol `ADMIN` en `.middleware()` y devuelven `acl: "private"`.

### Consecuencias
Ningún archivo LMS puede descargarse sin URL firmada generada por servidor. Pendiente aplicar validación de `auth()` también a los uploaders administrativos del e-commerce base.

---

## ADR-010 — Sistema de diseño basado en templates *Tasty Daily* y estilo *Emerald Noir*
**Fecha:** 2026-04-13
**Estado:** Aceptada

### Contexto
Se necesitaba una línea visual coherente para Home, Catálogo, Detalle de Producto y Checkout que además pudiera personalizarse en vivo desde el panel de administración.

### Decisión
Adoptar los módulos de referencia en `template/1.0.10/` (`home_tasty_daily_platform`, `catalog_tasty_daily_platform`, `product_detail_tasty_daily_platform`, `checkout_tasty_daily_platform`, `emerald_noir`) sobre Tailwind CSS v4 + shadcn/ui, exponiendo paleta de colores y toggles en el singleton `SiteConfig`.

### Consecuencias
Branding personalizable sin redeploys. Se mantiene `SiteConfig` con `id = 1` (arquitectura monotienda).

---

## ADR-011 — Resolución manual de `next-intl/config` en Turbopack (Next.js 16.2)
**Fecha:** 2026-04-24
**Estado:** Aceptada

### Contexto
El plugin oficial de `next-intl` utilizaba la clave deprecada `experimental.turbo`, generando advertencias/errores en Next.js 16.2 con Turbopack estable.

### Decisión
Configurar `turbopack.resolveAlias["next-intl/config"] = "./src/i18n/request.ts"` directamente en `next.config.ts` e integrar `createMiddleware(routing)` dentro de `src/proxy.ts` junto a la protección de rutas de Auth.js.

### Consecuencias
Build limpio en Next.js 16.2. Revisar al actualizar `next-intl` a una versión con soporte nativo para Next.js 16 Turbopack.

---

## ADR-012 — Separación física de `User` (Staff/Admin) y `Customer` (Clientes) con Auth.js JWT
**Fecha:** 2026-04-11
**Estado:** Aceptada

### Contexto
Los clientes pueden comprar como invitados (`password: null`), autenticarse por WhatsApp OTP y solicitar borrado GDPR, mientras que los operadores internos (`ADMIN`/`STAFF`) requieren permisos RBAC estrictos y trazabilidad sobre órdenes.

### Decisión
Mantener tablas separadas (`users` y `customers`) unificadas bajo una sola instancia de Auth.js v5 (`src/auth.ts`) con estrategia JWT, discriminando el rol (`ADMIN`, `STAFF`, `CUSTOMER`) en el token y aislando rutas `/admin/*` y `/cuenta/*` desde `src/proxy.ts`.

### Consecuencias
Separación limpia de ciclo de vida (por ejemplo, purga GDPR de clientes sin riesgo sobre cuentas staff). Al usar estrategia JWT, los cambios de `isBlocked` o `isActive` se mitigan mediante `ADR-013`.

---

## ADR-013 — Revocación híbrida de sesiones JWT (Redis + revalidación periódica en DB)
**Fecha:** 2026-12-07
**Estado:** Aceptada

### Contexto
Con Auth.js v5 `Credentials` provider en estrategia `jwt`, bloquear un `Customer` o desactivar un `User` no invalidaba sesiones ya emitidas hasta expirar el token.

### Alternativas consideradas
| Opción | Pros | Contras |
|---|---|---|
| Migrar a `strategy: "database"` | Revocación nativa | `Credentials` en Auth.js v5 no soporta DB sessions limpiamente; añade 1 query por request |
| Revocación híbrida (Redis blacklist + check DB cada 5 min + `maxAge: 7d`) | Revocación instantánea con Redis y máximo 5 min de ventana sin Redis; bajo costo en Neon | Requiere invocar `revokeUserSession(id)` en acciones de desactivación/purga |

### Decisión
Acortar `session.maxAge` a 7 días en `src/auth.ts`, comprobar `isSessionRevoked` en Redis (clave `revoked_session:<id>`) en cada evaluación de `jwt`, y revalidar `isBlocked`/`isActive`/`role` contra Prisma cada 5 minutos (`SESSION_REVALIDATE_INTERVAL_MS`).

### Consecuencias
Las cuentas desactivadas, degradadas o purgadas pierden acceso inmediatamente cuando Upstash está configurado (y en ≤ 5 min en modo solo DB).
