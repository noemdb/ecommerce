# TODO.md — Ecommerce Premium

> Estado real del proyecto verificado contra el código fuente al 2026-05-02 (y pendientes abiertos de Fase 6 / auditoría de seguridad).

## Leyenda de estado
- 🔲 Por hacer
- 🔄 En progreso
- 🧪 En pruebas
- ✅ Hecho
- ⛔ Bloqueado

## Plan por fases

### Fase 1–5 — E-commerce Base, Admin, SiteConfig, Nosotros y LMS Core
| Bloque | Estado | Criterios de aceptación | Notas |
|---|---|---|---|
| Setup Next.js 16 + Prisma + Neon + Auth.js v5 + RBAC | ✅ | Login unificado JWT, `src/proxy.ts` protegiendo `/admin` y `/cuenta` | Revisar hallazgo de `AUTH_SECRET` fallback |
| Catálogo público, filtros, detalle por slug, carrito Zustand y Checkout | ✅ | Compra con comprobante UploadThing, descuento de stock y email `OrderPending` | Revisar recálculo de precios en servidor |
| Portal `/cuenta` (pedidos, perfil, bitácora, zona-riesgo GDPR) | ✅ | Cliente consulta pedidos, actualiza perfil y solicita baja GDPR | Completo |
| Panel `/admin` (órdenes, productos, categorías, proveedores, inventario, reseñas, prompts, usuarios, métricas, backup JSON, CSV export) | ✅ | CRUD completo con RBAC y exportación CSV `/api/admin/export/[type]` | Completo |
| `SiteConfig` dinámico y constructor `/nosotros` (`BusinessProfile`) | ✅ | Edición de branding, colores, toggles y secciones dinámicas | Completo |
| Subsistema LMS Core (cursos, módulos, lecciones, matrícula automática, progreso, recursos privados con Signed URL, certificados PDF, analytics) | ✅ | Tablas migradas, uploaders `acl: "private"`, `getProtectedResourceUrl` (300s) | Falta activar `sendEnrollmentEmail` en `admin-order.ts:57` |

### Fase 6 — WhatsApp OTP, i18n completo y Endurecimiento de Seguridad
| Bloque | Estado | Criterios de aceptación | Notas |
|---|---|---|---|
| WhatsApp OTP backend (`send-otp`, provider `whatsapp-otp` en `src/auth.ts`, webhook `/api/webhooks/whatsapp`) | ✅ | Normalización `phoneDigitsSchema`, rate limit por IP+teléfono, verificación HMAC `x-hub-signature-256` | Listo para credenciales reales de Meta |
| UI de login por WhatsApp OTP en `/login` | 🔄 | Pestaña/flujo de teléfono + PIN integrado con `signIn("whatsapp-otp")` | Verificar experiencia completa en `CustomerLoginForm` |
| Internacionalización (`es`/`en`) completa en toda la app | 🔄 | Paridad automática verificada por `i18n-parity.test.ts` (14 namespaces en `es.json` / `en.json`); pendiente migrar componentes internos restantes a `useTranslations` | Diccionarios listos para catálogo, detalle, reseñas, carrito, `/cuenta`, LMS y footer |
| Sprint 2 — Máquina de estados `OrderStatus`, Kardex automático y Emails LMS reales | ✅ | `order-state-machine.ts` en servidor + UI, `InventoryMovement` `SALIDA`/`ENTRADA` + reposición en cancelación/rechazo, `CourseEnrolled` y `CourseCertificateIssued` con Resend | Completado y verificado con Vitest + typecheck + ESLint |
| Sprint 1 — Seguridad P0 + ESLint + Vitest | ✅ | HMAC WhatsApp, Security Headers/CSP Report-Only, Rate Limiting Upstash transversal, Revocación JWT híbrida (`ADR-013`), ESLint 9.25+, Vitest + unit tests | Completado; falta promover CSP de Report-Only a enforce tras 48–72h |
| Sprint 3 — Testing unitario (checkout, LMS, errores), `AppActionResult<T>`, CI GitHub Actions y `AGENTS.md` | ✅ | 9 suites Vitest, `handleActionError`, `.github/workflows/ci.yml`, índice `docs/` en `AGENTS.md` | Playwright E2E opcional para pruebas contra DB efímera |
| Sprint 4 — Caché con tags (`SiteConfig`/`Nosotros`), SEO técnico (`generateMetadata`, `robots`, `sitemap`, JSON-LD), Logger estructurado, `GET /api/health` y `README`/`RUNBOOK` | ✅ | `cache-tags.ts` con `revalidateTag(tag, { expire: 0 })`, SEO completo en `/producto/[slug]`, logger con redacción de secretos, healthcheck DB y guía operativa | Plan Staff Engineer 01–04 completado |

## Checklist de validación por bloque (Paso 04)
Antes de marcar cualquier bloque como ✅ Hecho:
- [ ] Funciona según lo esperado
- [ ] Maneja errores y casos límite
- [ ] Tiene tests/validaciones
- [ ] Tiene sentido lógico dentro del dominio (ver `DOMAIN.md`)
- [ ] Si expone/consume API, está documentado en `API.md`
- [ ] Si toca datos sensibles, revisado contra `SECURITY.md`

## Bloqueos activos
| Bloque | Motivo del bloqueo | Desde | Siguiente acción |
|---|---|---|---|
| Envío real de WhatsApp OTP | Requiere plantilla `auth_otp` aprobada y tokens de Meta Graph API en producción (en dev usa `devMode` con log en consola) | — | Configurar `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` y `WHATSAPP_VERIFY_TOKEN` |

## Backlog (sin priorizar todavía)
- Limpiar logs `console.error("[CHECKOUT_ACTION]...")` de depuración en `src/actions/checkout.ts`.
- Agregar rate limiting (`@upstash/ratelimit`) en login, registro y checkout.
- Estandarizar Conventional Commits en el repositorio y documentar guía de despliegue/setup local (`README.md` o `RUNBOOK.md`).
- Vincular `docs/` desde `AGENTS.md` para carga automática de contexto en futuras sesiones con agentes de IA.
