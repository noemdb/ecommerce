# CONVENTIONS.md — Ecommerce Premium

> Convenciones reales observadas en el código fuente y configuración (`tsconfig.json`, `eslint.config.mjs`, `components.json`, `AGENTS.md`).

## Estructura de carpetas
```
ecommerce/
├── docs/                  # Documentación viva del proyecto (+ docs/guiaFile/ plantillas)
├── messages/              # Diccionarios i18n (es.json, en.json)
├── prisma/
│   ├── schema.prisma      # Esquema único de PostgreSQL (e-commerce + Nosotros + LMS)
│   ├── migrations/        # Migraciones Prisma Migrate
│   ├── seed.ts            # Seed principal
│   └── customSeed/        # Datasets temáticos (default, biologia, papercraffting, reposteria)
├── public/                # Activos estáticos
├── spec/                  # Especificaciones históricas y walkthroughs por fase
├── src/
│   ├── actions/           # Server Actions por dominio (+ src/actions/lms/)
│   ├── app/
│   │   ├── api/           # Route Handlers HTTP (auth, uploadthing, export, whatsapp)
│   │   └── [locale]/      # Rutas localizadas: (public)/, cuenta/, admin/
│   ├── components/        # Componentes React agrupados por dominio + ui/ (shadcn)
│   ├── hooks/             # Custom hooks (use-debounce.ts, hooks/lms/)
│   ├── i18n/              # Configuración next-intl (routing.ts, request.ts, navigation.ts)
│   ├── lib/               # Infraestructura y lógica compartida (prisma, rbac, email, lms, validators, site-config)
│   ├── store/             # Zustand stores (cart.ts)
│   ├── types/             # Tipos globales (actions.ts, lms.ts, next-auth.d.ts)
│   ├── auth.ts            # Configuración Auth.js v5
│   └── proxy.ts           # Middleware Next.js 16 (next-intl + protección de rutas)
└── template/              # Referencias de diseño visual (Emerald Noir / Tasty Daily)
```

## Convenciones de nombres
| Elemento | Convención | Ejemplo real |
|---|---|---|
| Componentes React | `PascalCase.tsx` | `OrderPending.tsx`, `HeroBanner.tsx` |
| Archivos de utilidades / actions | `kebab-case.ts` (o `<dominio>.actions.ts` en LMS) | `admin-order.ts`, `course.actions.ts` |
| Schemas Zod | `<Entidad>Schema` en `src/lib/validators/` o `src/lib/lms/schemas/` | `checkoutSchema`, `CreateCourseSchema` |
| Server Actions | `camelCase` terminado en `Action` (e-commerce) o verbo directo (LMS) | `createOrderAction`, `markLessonComplete` |
| Rutas UI | Español en `kebab-case` bajo `/[locale]/` | `/admin/ordenes`, `/cuenta/zona-riesgo` |
| Rutas API | Inglés en `kebab-case` bajo `/api/` | `/api/admin/export/[type]`, `/api/auth/whatsapp/send-otp` |
| Tablas DB (`@@map`) | `snake_case` plural (excepto singletons) | `order_items`, `lesson_resources`, `site_config` |
| Alias de importación | `@/*` mapeado a `src/*` | `import { prisma } from "@/lib/prisma"` |

## Estilo de código
- **Linter:** ESLint 9 flat config ([eslint.config.mjs](file:///home/nuser/code/ecommerce/eslint.config.mjs)) con `eslint-config-next/core-web-vitals` y `eslint-config-next/typescript`. Comando: `npm run lint`.
- **Compilador React:** `reactCompiler: true` habilitado en `next.config.ts`.
- **Reglas del proyecto (`AGENTS.md`):** Next.js 16 tiene cambios rompedores respecto a versiones previas (como `src/proxy.ts` y `params` como `Promise`); consultar `node_modules/next/dist/docs/` antes de usar APIs nuevas o modificadas.

## Patrones preferidos
- **Server Components por defecto** para carga inicial de datos con Prisma; `"use client"` solo en componentes interactivos.
- **Server Actions tipadas** con validación Zod en servidor y retorno estructurado (`ActionResult` en e-commerce, `LmsActionResult<T>` en LMS).
- **Errores tipados de dominio** (`AppError`, `UnauthorizedError`, `NotFoundError`, `ForbiddenError`, `ConflictError` en `src/lib/errors.ts`).
- **Guards centralizados** (`requirePermission`, `requireCustomerSession`, `requireStaffSession` en `src/lib/rbac.ts`; `requireCourseEnrollment` en `src/lib/lms/access-guard.ts`).
- **Revalidación explícita** con `revalidatePath` tras mutaciones en Server Actions.
- **Transacciones Prisma (`prisma.$transaction`)** para operaciones compuestas (creación de orden + stock, actualización de estado + historial).

## Patrones a evitar
- Guardar URLs públicas (`fileUrl`) de archivos protegidos del LMS en base de datos — guardar exclusivamente `fileKey`.
- Usar `middleware.ts` clásico en Next.js 16 — usar `src/proxy.ts`.
- Usar el plugin `createNextIntlPlugin` directamente mientras dependa de `experimental.turbo` — mantener `turbopack.resolveAlias` en `next.config.ts`.
- Confiar en datos calculados en el cliente (como precios de carrito o permisos de UI) sin revalidar en servidor.
- Dejar logs de depuración `console.error("[CHECKOUT_ACTION]...")` en producción.

## Convenciones de commits / control de versiones
- Rama principal: `main`.
- Historial actual mezcla commits tipo `wip YYYY-MM-DD_HH:MM:SS` y Conventional Commits (`fix: ...`). **Recomendación:** estandarizar Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`) para facilitar changelogs y auditorías.
- `vercel.json` deshabilita despliegues automáticos en `main` y `develop`.

## Convenciones de testing
- **Framework:** Vitest (`vitest.config.mts`, comando `npm test` / `npm run check`).
- **Qué se testea obligatoriamente:** Lógica de checkout (precios server-side y stock atómico), máquina de estados de órdenes, acceso y matrícula LMS, seguridad (HMAC, rate limiting, revocación JWT), manejo de errores (`handleActionError`), validadores Zod y paridad i18n (`es.json` vs `en.json`).
- **CI:** `.github/workflows/ci.yml` ejecuta `typecheck`, `vitest` y `next build` en cada PR/push a `main`.

## Hallazgos de auditorías (histórico)
| Fecha | Hallazgo | Convención resultante |
|---|---|---|
| 2026-05-02 | Inconsistencia de contratos entre Server Actions base (`ActionResult`) y LMS (`LmsActionResult<T>`) | Documentar ambos contratos explícitamente en `src/types/actions.ts` y `API.md`; nuevos módulos deben usar resultado discriminado `{ ok: true, data } \| { ok: false, error }`. |
| 2026-05-02 | Uploaders de imágenes admin en `src/lib/uploadthing.ts` sin check de `auth()` | Todo nuevo endpoint de UploadThing que no sea explícitamente público debe validar `auth()` y `role` en `.middleware()`. |
| 2026-05-02 | `console.error` usado para logs informativos en `src/actions/checkout.ts` | Reservar `console.error` exclusivamente para excepciones y fallos reales. |
