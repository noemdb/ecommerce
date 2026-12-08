# Plan 04 — Rendimiento, SEO y Operación (Prioridad P2)

**Objetivo:** Reducir carga redundante sobre Neon PostgreSQL mediante caché cross-request con invalidación por tags, habilitar SEO técnico completo para captación orgánica, incorporar observabilidad estructurada y documentar la operación del sistema.
**Dependencias:** Recomendado ejecutar tras Tracks 01–03 (especialmente CI y tests en verde).

---

## 1. Estrategia de Caché Cross-Request (`revalidateTag` / Next.js 16)

### Problema actual
- [src/lib/site-config/get-site-config.ts](file:///home/nuser/code/ecommerce/src/lib/site-config/get-site-config.ts) y [src/lib/nosotros/get-nosotros.ts](file:///home/nuser/code/ecommerce/src/lib/nosotros/get-nosotros.ts) solo usan React `cache()`, que deduplica dentro de **un mismo request**, pero vuelve a consultar Neon PostgreSQL en **cada visita** (incluso el comentario de `get-site-config.ts:3` menciona `unstable_cache` con tag `"site-config"`, pero nunca se implementó).
- El catálogo público (`categories`, productos destacados) también golpea la DB en cada carga.

### Diseño técnico (Alineado a Next.js 16)
> **Nota:** Antes de implementar, revisar `node_modules/next/dist/docs/` (regla en `AGENTS.md`) para elegir entre `unstable_cache` (estable en Next 15/16) o `cacheComponents: true` + `"use cache"` + `cacheTag` + `updateTag` (evaluando compatibilidad con `next-intl` y rutas dinámicas con `auth()`).

#### Taxonomía de Cache Tags (`src/lib/cache-tags.ts`)
| Tag | Datos cacheados | TTL (`revalidate`) | Dónde se invalida (`revalidateTag` / `updateTag`) |
|---|---|---|---|
| `site-config` | `SiteConfig` singleton (`id=1`) | 3600s (1h) | `updateSiteConfig` (`src/app/[locale]/admin/site-config/actions.ts`) y `database-manager.ts` |
| `nosotros` | `BusinessProfile` + `ProfileSection` publicadas | 3600s (1h) | Todas las mutaciones en `src/actions/nosotros.ts` y `seedNosotrosFromJSON` |
| `categories` | Árbol de categorías activas | 1800s (30m) | `src/actions/category.ts` |
| `catalog` | Secciones Home (`isFeatured`, `isBestSeller`, `isNew`) | 300s (5m) | `src/actions/product.ts`, `src/actions/inventory.ts`, `src/actions/review.ts` |
| `product:<slug>` | Ficha de producto individual | 300s (5m) | `updateProductAction`, `deleteProductAction`, `moderateReviewAction`, `createOrderAction` |

- **Regla estricta:** **Nunca** cachear datos privados por usuario (`/cuenta/*`, `/admin/*`, `CourseEnrollment`, `LessonProgress`, URLs firmadas LMS).

### Archivos afectados
- `src/lib/cache-tags.ts` (nuevo)
- `src/lib/site-config/get-site-config.ts`
- `src/lib/nosotros/get-nosotros.ts`
- `src/app/[locale]/admin/site-config/actions.ts`, `src/actions/nosotros.ts`, `src/actions/category.ts`, `src/actions/product.ts`

---

## 2. SEO Técnico y Datos Estructurados (JSON-LD)

### Problema actual
- [src/app/[locale]/(public)/producto/[slug]/page.tsx](file:///home/nuser/code/ecommerce/src/app/%5Blocale%5D/(public)/producto/%5Bslug%5D/page.tsx) **no exporta `generateMetadata()`**, aunque el modelo `Product` ya tiene `metaTitle`, `metaDescription`, `images`, `averageRating` y `totalReviews`.
- No existen `src/app/sitemap.ts` ni `src/app/robots.ts`.
- No hay marcado estructurado JSON-LD (`Product`, `Course`, `Organization`) para *rich snippets* en Google.

### Diseño técnico
1. **`generateMetadata()` en páginas públicas clave:**
   - `producto/[slug]/page.tsx`: usar `product.metaTitle || product.name`, `product.metaDescription || product.description.slice(0, 160)`, OpenGraph (`images` con la imagen `isPrimary`), `alternates.canonical` y `alternates.languages` (`es`, `en`).
   - `nosotros/page.tsx`: usar `BusinessProfile.fullName` y `tagline`.
2. **`src/app/robots.ts`:**
   - Permitir `/`, `/es/`, `/en/`, `/producto/`, `/nosotros/`.
   - Bloquear (`disallow`) `/admin`, `/es/admin`, `/en/admin`, `/cuenta`, `/es/cuenta`, `/en/cuenta`, `/api`.
   - Referenciar `sitemap: "${NEXT_PUBLIC_APP_URL}/sitemap.xml"`.
3. **`src/app/sitemap.ts`:**
   - Generar entradas dinámicas para rutas estáticas públicas + todos los `Product` activos (`slug`, `updatedAt`) en ambos locales (`es` y `en`) con `alternates.languages`.
4. **JSON-LD (`src/components/seo/JsonLd.tsx`):**
   - En Home: esquema `Organization` / `WebSite` alimentado desde `SiteConfig`.
   - En `/producto/[slug]`: esquema `Product` (con `Offer`: `price`, `priceCurrency`, `availability` basado en `stock > 0 || type === "SERVICE"`, y `AggregateRating` cuando `totalReviews > 0`); si `type === "SERVICE"` y tiene `courseId`, emitir esquema `Course` adicional.
   - Sanitizar serialización JSON-LD escapando `<` (`JSON.stringify(data).replace(/</g, "\\u003c")`) para prevenir XSS.

### Archivos afectados
- `src/app/robots.ts` (nuevo)
- `src/app/sitemap.ts` (nuevo)
- `src/components/seo/JsonLd.tsx` (nuevo)
- `src/app/[locale]/(public)/producto/[slug]/page.tsx`
- `src/app/[locale]/(public)/nosotros/page.tsx`
- `src/app/[locale]/(public)/page.tsx`

---

## 3. Observabilidad, Logging Estructurado y Error Tracking

### Problema actual
Los errores se registran con `console.error("[TAG]", error)` dispersos sin correlación, sin nivel estructurado y sin alertas cuando fallan flujos críticos (emails Resend, webhook WhatsApp, matrícula automática LMS, subida UploadThing).

### Diseño técnico
1. **Logger estructurado ligero (`src/lib/logger.ts`):**
   - Emite JSON en producción (`{ level, event, timestamp, context, error }`) compatible con Vercel Logs / Axiom / Datadog, y formato legible en `development`.
   - Redacción automática de campos sensibles (`password`, `token`, `pin`, `authorization`, `cookie`, `secret`) antes de serializar.
   - Niveles: `info`, `warn`, `error`.
2. **Error Tracking (Sentry — opcional por env `SENTRY_DSN`):**
   - Instalar `@sentry/nextjs` (solo activo si `SENTRY_DSN` está configurado) para capturar excepciones no manejadas en Server Actions, Route Handlers y cliente, con `src/app/global-error.tsx`.
3. **Health Check endpoint (`GET /api/health`):**
   - Verifica conectividad básica a Neon (`SELECT 1`) y devuelve `{ status: "ok", timestamp }` (`200`) o `503` si la DB no responde (sin exponer credenciales ni detalles internos), útil para monitores de uptime (BetterStack / UptimeRobot).

### Archivos afectados
- `src/lib/logger.ts` (nuevo)
- `src/app/api/health/route.ts` (nuevo)
- `src/app/global-error.tsx` (nuevo)
- Migración progresiva de `console.error` en `src/actions/checkout.ts`, `src/actions/admin-order.ts`, `src/app/api/webhooks/whatsapp/route.ts`, `src/lib/lms/resource-access.ts`.

---

## 4. Documentación Operativa (`README.md` y `docs/RUNBOOK.md`)

### Problema actual
[README.md](file:///home/nuser/code/ecommerce/README.md) conserva la plantilla genérica de `create-next-app` sin explicar cómo levantar Neon, correr migraciones, cargar los datasets temáticos de `prisma/customSeed/` ni desplegar manualmente en Vercel (dado que `vercel.json` desactiva auto-deploys).

### Diseño técnico
1. **Reescribir `README.md`:**
   - Descripción breve + enlace a `docs/PROJECT.md` y `docs/ARCHITECTURE.md`.
   - Requisitos (Node `22.x || 24.x`), copia de `.env.example` → `.env`, `npm install`, `npx prisma migrate dev`, `npm run db:seed`, `npm run dev`.
   - Tabla de scripts (`dev`, `build`, `lint`, `typecheck`, `test`, `db:studio`).
2. **Crear `docs/RUNBOOK.md`:**
   - Procedimiento de despliegue controlado en Vercel (`vercel --prod` + checklist pre-deploy).
   - Procedimiento de migración segura en producción y rollback en Neon (uso de Neon branching antes de migraciones destructivas).
   - Procedimiento de respaldo/restauración JSON desde `/admin/backup` y carga de `prisma/customSeed/`.
   - Playbook de incidentes comunes (caída de Resend, expiración de tokens Meta WhatsApp, rotación de `AUTH_SECRET`, limpieza de archivos huérfanos en UploadThing).

---

## Plan de verificación (Track 04)
1. **Caché:** Medir en logs de Prisma / Neon que recargar `/` 5 veces consecutivas dispara 1 sola consulta a `site_config` y que guardar cambios en `/admin/site-config` refleja el cambio inmediatamente en `/`.
2. **SEO:** Validar `/robots.txt`, `/sitemap.xml`, meta tags OpenGraph en `/producto/[slug]` y JSON-LD con *Google Rich Results Test* / validador Schema.org.
3. **Operación:** Verificar `GET /api/health` responde `200`, simular un error en `logger.error` confirmando que campos `password`/`token` salen redactados, y seguir `README.md` desde cero en una instalación limpia.
