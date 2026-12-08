<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Contexto vivo del proyecto (`docs/`)
Antes de implementar cambios significativos, consulta el contexto mínimo del proyecto:
- `docs/PROJECT.md` — Alcance, usuarios objetivo y propuesta de valor.
- `docs/ARCHITECTURE.md` — Stack, capas, `src/proxy.ts` y variables de entorno.
- `docs/TODO.md` — Estado real por fases y bloqueos activos.

Según el área que toques, consulta también:
- `docs/DOMAIN.md` — Glosario ubicuo y máquina de estados (`OrderStatus`, `ReviewStatus`).
- `docs/DATABASE.md` — Esquema Prisma/Neon, migraciones y retención PII/GDPR.
- `docs/API.md` — Route Handlers y Server Actions (`AppActionResult<T>`).
- `docs/SECURITY.md` — Matriz RBAC, rate limiting, headers y protección LMS.
- `docs/CONVENTIONS.md` — Convenciones de código, patrones y testing (`npm run check`).
- `docs/DECISIONS.md` — ADRs inmutables (`ADR-001`..`ADR-013`).
