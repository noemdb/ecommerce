# Ecommerce Premium + LMS

Plataforma full-stack de comercio electrónico y aula virtual (LMS) construida con **Next.js 16.2**, **React 19**, **Prisma 5 + Neon PostgreSQL**, **Auth.js v5**, **UploadThing v7**, **Resend**, **Upstash Redis** y **next-intl (`es`/`en`)**.

## Documentación del proyecto
La memoria técnica viva vive en `docs/`:
- [PROJECT.md](./docs/PROJECT.md) — Alcance, usuarios y propuesta de valor.
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Stack, capas, `src/proxy.ts` y variables de entorno.
- [DOMAIN.md](./docs/DOMAIN.md) — Lenguaje ubicuo y máquina de estados (`OrderStatus`, `ReviewStatus`).
- [DATABASE.md](./docs/DATABASE.md) — Esquema Prisma/Neon (25 modelos) y retención PII/GDPR.
- [API.md](./docs/API.md) — Route Handlers y Server Actions.
- [SECURITY.md](./docs/SECURITY.md) — Matriz RBAC, rate limiting, headers, HMAC y protección LMS.
- [CONVENTIONS.md](./docs/CONVENTIONS.md) — Convenciones de código y testing.
- [DECISIONS.md](./docs/DECISIONS.md) — ADRs (`ADR-001`..`ADR-013`).
- [RUNBOOK.md](./docs/RUNBOOK.md) — Operación, despliegues, respaldos e incidentes.
- [TODO.md](./docs/TODO.md) — Estado real por fases.

## Requisitos previos
- **Node.js** `22.x` o `24.x`
- Base de datos **Neon PostgreSQL** (`DATABASE_URL` y `DIRECT_URL`)
- Cuentas/claves de **UploadThing**, **Resend** y (recomendado) **Upstash Redis**

## Instalación local

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp .env.example .env
# Generar AUTH_SECRET seguro:
openssl rand -base64 32

# 3. Aplicar migraciones y poblar datos iniciales
npx prisma migrate dev
npm run db:seed

# 4. Levantar servidor de desarrollo
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000).

## Scripts principales

| Comando | Descripción |
|---|---|
| `npm run dev` | Inicia Next.js en modo desarrollo (Turbopack). |
| `npm run build` | Ejecuta `prisma generate && prisma migrate deploy && next build`. |
| `npm run typecheck` | Verificación estricta de TypeScript (`tsc --noEmit`). |
| `npm run lint` | Ejecuta ESLint 9 sobre `src/`. |
| `npm test` | Ejecuta la suite unitaria con Vitest. |
| `npm run check` | Ejecuta `typecheck` + `test`. |
| `npm run db:seed` | Ejecuta `prisma/seed.ts`. |
| `npm run db:studio` | Abre Prisma Studio. |

## Sistema de diseño (ADR-010)
Basado en los módulos de referencia en `template/1.0.10/` (`home_tasty_daily_platform`, `catalog_tasty_daily_platform`, `product_detail_tasty_daily_platform`, `checkout_tasty_daily_platform` y estilo `emerald_noir`), personalizables en vivo desde `/admin/site-config`.
