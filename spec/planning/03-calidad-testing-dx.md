# Plan 03 — Calidad de Código, Testing y DX (Prioridad P1)

**Objetivo:** Establecer una red de seguridad automatizada (linter operativo, tests unitarios/integración/E2E, CI gate), unificar contratos de Server Actions y optimizar el flujo de trabajo para humanos y agentes de IA.
**Dependencias:** El bloque `3.1` (ESLint + Vitest) debe ejecutarse **primero** para servir de base a los Tracks 01 y 02.

---

## 1. Reparar ESLint (`npm run lint`) y Calidad Estática

### Problema actual
[eslint.config.mjs](file:///home/nuser/code/ecommerce/eslint.config.mjs#L1) importa `defineConfig, globalIgnores` desde `"eslint/config"`, pero `package.json` tiene fijado `"eslint": "9.17.0"` (subpath `./config` fue introducido en ESLint `9.22.0`). Como consecuencia, `npm run lint` falla inmediatamente con `ERR_PACKAGE_PATH_NOT_EXPORTED`.

### Diseño técnico
1. Actualizar `eslint` a `^9.25.0` (compatible con `eslint-config-next@16.2.0` y flat config `eslint/config`).
2. Agregar scripts estandarizados en [package.json](file:///home/nuser/code/ecommerce/package.json):
   - `"typecheck": "tsc --noEmit"`
   - `"lint": "eslint src/"`
   - `"lint:fix": "eslint src/ --fix"`
   - `"check": "npm run typecheck && npm run lint && npm run test"`
3. Ejecutar `npm run lint` sobre todo `src/` y clasificar warnings/errores:
   - Corregir errores reales (especialmente `any` peligrosos en acciones de checkout/auth y hooks mal declarados).
   - Evitar silenciar reglas globalmente salvo justificación documentada en `docs/CONVENTIONS.md`.

### Archivos afectados
- `package.json`, `package-lock.json`
- `eslint.config.mjs` (si requiere ajustes de reglas específicas)

---

## 2. Arquitectura de Testing (Vitest + Playwright)

### Problema actual
El repositorio tiene **0 tests automatizados**. Toda verificación depende de pruebas manuales en navegador, haciendo riesgosos los cambios en checkout, RBAC, inventario y LMS.

### Diseño técnico — Pirámide pragmática

#### Capa A — Unit & Domain Tests (Vitest)
- **Dependencias dev:** `vitest`, `@vitejs/plugin-react` (si se testean componentes), `vite-tsconfig-paths`.
- **Configuración:** `vitest.config.ts` resolviendo alias `@/*` → `./src/*`, entorno `node` por defecto.
- **Scripts:** `"test": "vitest run"`, `"test:watch": "vitest"`, `"test:coverage": "vitest run --coverage"`.
- **Batería prioritaria (Fase 1 — alto ROI):**
  1. `tests/unit/validators.test.ts`: `phoneDigitsSchema`, `normalizePhone`, `checkoutSchema`, `checkoutItemsSchema`, `lms.schemas.ts`.
  2. `tests/unit/order-state-machine.test.ts`: todas las transiciones permitidas/prohibidas y `shouldRestockOnTransition`.
  3. `tests/unit/checkout.test.ts`: mock de Prisma `$transaction` verificando que `createOrderAction`:
     - ignora precios manipulados del cliente y usa `variant.price` / `promoPrice` / `price` de DB,
     - consolida ítems duplicados,
     - aborta ante stock insuficiente (`count === 0`),
     - crea `InventoryMovement` `SALIDA` solo para `PRODUCT` (no `SERVICE`).
  4. `tests/unit/lms-access.test.ts`: `requireCourseEnrollment`, `getProtectedResourceUrl` (rechaza no matriculados, devuelve URL firmada TTL 300s), `autoEnrollCustomerToCourses` (idempotente), `recalculateCourseProgress` (0%, parcial, 100% marca `completedAt`).
  5. `tests/unit/security.test.ts`: `whatsapp-signature` HMAC y `rate-limit` helper.
  6. `tests/unit/i18n-parity.test.ts`: paridad de claves entre `messages/es.json` y `messages/en.json`.

#### Capa B — E2E Smoke Tests (Playwright)
- **Dependencias dev:** `@playwright/test`.
- **Configuración:** `playwright.config.ts` levantando servidor de pruebas contra base de datos de test (branch efímero de Neon o DB local seeded con `prisma/seed.ts`).
- **Flujos críticos (4 specs):**
  1. `e2e/public-catalog.spec.ts`: Home → filtro categoría → ficha de producto → agregar al carrito.
  2. `e2e/checkout-flow.spec.ts`: Carrito → formulario checkout → confirmación de orden.
  3. `e2e/rbac-protection.spec.ts`: Acceso anónimo a `/admin` y `/cuenta` redirige a `/login`; `CUSTOMER` no accede a `/admin`.
  4. `e2e/lms-player.spec.ts`: Cliente matriculado abre lección y recibe recurso firmado; no matriculado es bloqueado.

### Archivos afectados
- `vitest.config.ts`, `playwright.config.ts` (nuevos)
- `tests/unit/*.test.ts`, `tests/e2e/*.spec.ts` (nuevos)
- `package.json`

---

## 3. Unificación Gradual de Contratos de Server Actions

### Problema actual
[src/types/actions.ts](file:///home/nuser/code/ecommerce/src/types/actions.ts) mantiene dos formatos incompatibles:
- E-commerce base: `ActionResult` (`{ success: boolean; message?: string; error?: string; fieldErrors?: ...; data?: any }`) — `data` es `any` y no es una unión discriminada (TypeScript no garantiza que `data` exista cuando `success === true`).
- LMS: `LmsActionResult<T>` (`{ ok: true; data: T } | { ok: false; error: string }`).

### Diseño técnico (Migración sin big-bang)
1. Definir en [src/types/actions.ts](file:///home/nuser/code/ecommerce/src/types/actions.ts) un tipo genérico discriminado canónico:
   ```ts
   export type AppActionResult<T = void> =
     | { ok: true; data: T; message?: string }
     | { ok: false; error: string; code?: string; fieldErrors?: Record<string, string[]> };
   ```
2. Mantener `LmsActionResult<T>` como alias compatible de `AppActionResult<T>` y marcar `ActionResult` como `@deprecated` con comentarios JSDoc.
3. Crear un helper `handleActionError(error: unknown)` en `src/lib/errors.ts` que mapee `AppError` (`UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`), `ZodError` y errores Prisma (`P2002` unique constraint, `P2025` record not found) a `{ ok: false, error, code }` sin filtrar stack traces al cliente.
4. Migrar acciones por módulo cuando se toquen (empezando por `checkout.ts` y `admin-order.ts`), sin obligar un refactor masivo riesgoso en un solo PR.

---

## 4. Pipeline de CI (GitHub Actions) y DX para Agentes IA

### Diseño técnico
1. **GitHub Actions (`.github/workflows/ci.yml`):**
   - Trigger: `pull_request` y `push` a `main`.
   - Jobs en paralelo:
     - `quality`: `npm ci` → `npx prisma generate` → `npm run typecheck` → `npm run lint` → `npm test`.
     - `build`: `npm ci` → `npx prisma generate` → `npx next build` (con env vars dummy seguras para validar compilación RSC/Turbopack).
2. **Integración de `docs/` en [AGENTS.md](file:///home/nuser/code/ecommerce/AGENTS.md):**
   - Añadir sección breve **"Contexto del proyecto (`docs/`)"** enlazando `docs/PROJECT.md`, `docs/ARCHITECTURE.md`, `docs/TODO.md` y `docs/SECURITY.md` (más tabla de cuándo consultar `DOMAIN.md`, `DATABASE.md`, `API.md`, `CONVENTIONS.md`, `DECISIONS.md`).
   - Esto cumple el Paso 07 de `docs/guiaFile/GUIA.md` automáticamente en cada sesión nueva.

### Plan de verificación (Track 03)
- `npm run check` (typecheck + lint + unit tests) pasa en `< 30s` localmente.
- Pull Request de prueba dispara `.github/workflows/ci.yml` en verde.
- Cobertura mínima inicial ≥ 70% en `src/lib/` y `src/actions/checkout.ts` + `src/actions/admin-order.ts`.
