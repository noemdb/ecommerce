# Master Engineering Plan — Ecommerce Premium

**Autor:** Staff Engineer Planning
**Fecha:** 2026-12-07
**Base de código:** `ecommerce-premium` (Next.js 16.2, React 19.2, Prisma 5.22 + Neon, Auth.js v5 JWT, UploadThing v7, Resend, Upstash Redis, `next-intl` v3)
**Prerrequisito completado:** Remediación de Hallazgos 1–4 (`AUTH_SECRET` obligatorio, `requireAdminUpload()`, recálculo server-side y stock atómico en checkout, `phoneDigitsSchema` en WhatsApp OTP).

---

## Resumen ejecutivo

Este directorio contiene **4 planes técnicos integrales** para llevar la plataforma desde un estado funcional con deuda acumulada hacia un estándar de producción resiliente, testeable, observable y optimizado para tráfico real.

| # | Track | Documento | Prioridad | Esfuerzo estimado | Riesgo si se pospone |
|---|---|---|---|---|---|
| 01 | **Seguridad Pendiente** | [01-seguridad-pendiente.md](./01-seguridad-pendiente.md) | **P0 — Crítica** | 2–3 días | Abuso de endpoints públicos, webhooks falsificados, sesiones activas de cuentas bloqueadas. |
| 02 | **Funcionalidad a Medio Cerrar** | [02-funcionalidad-quick-wins.md](./02-funcionalidad-quick-wins.md) | **P1 — Alta** | 3–4 días | Stock desfasado con kardex, órdenes corrompidas por transiciones inválidas, alumnos sin email de matrícula, UI bilingüe rota. |
| 03 | **Calidad, Testing y DX** | [03-calidad-testing-dx.md](./03-calidad-testing-dx.md) | **P1 — Alta** | 3–4 días | Regresiones silenciosas en checkout/LMS, linter roto (`npm run lint`), contratos inconsistentes. |
| 04 | **Rendimiento, SEO y Operación** | [04-rendimiento-seo-operacion.md](./04-rendimiento-seo-operacion.md) | **P2 — Media** | 3–4 días | Sobrecarga innecesaria a Neon, baja indexación orgánica, depuración ciega en producción. |

---

## Grafo de dependencias y orden de ejecución

```mermaid
graph LR
    T3A["03.1 Fix ESLint + Vitest"] --> T1["01 Seguridad Pendiente"]
    T3A --> T2["02 Funcionalidad Quick Wins"]
    T1 --> T4["04 Rendimiento, SEO y Operación"]
    T2 --> T3B["03.2 Tests Integración + E2E"]
    T3B --> T4
```

### Secuencia recomendada (Sprints de 1 semana)
1. **Sprint 1 (Base de calidad + Seguridad P0):**
   - `03.1` Reparar ESLint (`npm run lint`) e instalar Vitest (0.5d) — habilita escribir tests unitarios desde el primer PR.
   - `01` Ejecutar completo el Track de Seguridad (HMAC WhatsApp, Security Headers/CSP, Rate Limiting Upstash, Revocación de sesiones bloqueadas) con sus tests unitarios.
2. **Sprint 2 (Integridad de negocio + Quick Wins):**
   - `02` Ejecutar completo el Track de Funcionalidad (Máquina de estados `OrderStatus`, Kardex `InventoryMovement` automático, Email real Resend para matrícula/certificado LMS, expansión i18n `es`/`en`).
3. **Sprint 3 (Testing E2E + Refactor de contratos):**
   - `03` Completar Playwright E2E, unificación gradual de `ActionResult` → `Result<T>`, CI en GitHub Actions y actualización de `AGENTS.md`.
4. **Sprint 4 (Performance, SEO y Operación):**
   - `04` Implementar caché cross-request con `revalidateTag` (`SiteConfig`, `BusinessProfile`, catálogo), `generateMetadata` + `sitemap.ts` + `robots.ts` + JSON-LD, logging estructurado/Sentry y `README.md`/`RUNBOOK.md`.

---

## Principios transversales (Staff Engineer Guardrails)
1. **Zero-downtime / Backward-compatible:** Ningún cambio de esquema rompe despliegues en curso; toda migración Prisma debe ser aditiva primero.
2. **Server-side authority:** Permisos, precios, transiciones de estado y rate limits se validan exclusivamente en el servidor.
3. **Tests como criterio de cierre:** Ningún PR de Tracks 01 y 02 se considera terminado sin pruebas automatizadas de los casos felices y de fallo.
4. **Documentación viva:** Al cerrar cada hito, actualizar `docs/SECURITY.md`, `docs/API.md`, `docs/DECISIONS.md` y `docs/TODO.md`.

---

## KPIs globales de éxito
- **Seguridad:** 100% de endpoints públicos con rate limiting o firma criptográfica; score `A` o superior en *Mozilla Observatory / SecurityHeaders.com*.
- **Integridad de datos:** 0 discrepancias entre `Product.stock` y la suma de `InventoryMovement`; 0 transiciones ilegales de `OrderStatus`.
- **Calidad:** `npm run lint`, `npx tsc --noEmit`, `npm test` (Vitest) y `npm run test:e2e` (Playwright) en verde en CI.
- **Rendimiento:** reducción ≥ 70% de lecturas a Neon para `site_config` y `business_profile` por request; TTFB en catálogo `< 250ms` en caché caliente.
