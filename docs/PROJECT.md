# PROJECT.md — Ecommerce Premium

> Documentación viva generada contra el código implementado (`package.json` v2.0.0 + módulos v2.1 / v3.0: SiteConfig, Nosotros, WhatsApp OTP, i18n y LMS).

## Elevator Pitch (máx. 3 frases)
**Ecommerce Premium** es una plataforma web full-stack de comercio electrónico y formación en línea (LMS) construida con Next.js 16 y PostgreSQL (Neon). Permite a negocios vender tanto productos físicos (`PRODUCT`) como servicios/cursos digitales (`SERVICE`), gestionando pagos por transferencia bancaria con comprobante, inventario, reseñas, contenido institucional editable y acceso protegido a lecciones multimedia. Incluye un panel administrativo con control de acceso por roles (`ADMIN`/`STAFF`), portal de clientes (`/cuenta`) y configuración dinámica de marca sin redeploys.

## Problema
- **¿Quién lo sufre hoy?** Emprendimientos y comercios en mercados donde el pago principal es transferencia bancaria o pago móvil (sin pasarela de tarjetas obligatoria) y que además venden cursos o servicios digitales junto a su catálogo físico.
- **¿Cómo lo resuelve hoy (sin esta app)?** Gestión dispersa entre WhatsApp, hojas de cálculo, comprobantes en galería y enlaces públicos de Google Drive/YouTube para cursos.
- **¿Por qué esa solución actual no alcanza?** No existe trazabilidad de estados de órdenes ni control de inventario, los enlaces de cursos se filtran fácilmente, el branding requiere tocar código y no hay autoservicio ni auditoría para el cliente.

## Usuarios objetivo
| Rol / Perfil | Necesidad principal | Nivel técnico esperado |
|---|---|---|
| **Visitante / Comprador invitado** | Explorar catálogo, filtrar por categoría/precio, agregar al carrito y comprar con comprobante de transferencia sin registro obligatorio. | Básico |
| **Cliente registrado (`CUSTOMER`)** | Consultar historial de pedidos, gestionar su perfil y bitácora, publicar reseñas, acceder a sus cursos matriculados y descargar recursos/certificados. | Básico |
| **Personal operativo (`STAFF`)** | Revisar y actualizar estados de órdenes, ajustar inventario y moderar reseñas. | Básico–Intermedio |
| **Administrador (`ADMIN`)** | Control total: catálogo, categorías, proveedores, usuarios, configuración visual (`SiteConfig`), página institucional (`Nosotros`), cursos/recursos LMS, respaldos JSON y purga GDPR. | Intermedio |

## Propuesta de valor
Unifica en un solo despliegue Next.js + Neon Postgres: tienda configurable en vivo (`SiteConfig`), checkout por transferencia con validación manual de comprobante, portal de clientes con cumplimiento GDPR (solicitud de borrado y purga), autenticación por email o WhatsApp OTP, soporte bilingüe (`es`/`en`), y un LMS integrado con matrícula automática al confirmar la orden y recursos multimedia privados servidos con URLs firmadas temporales.

## Alcance (Scope)
### Dentro del alcance (implementado)
- Catálogo público con hero rotativo, secciones destacadas, filtros, variantes, reseñas con rating desnormalizado y ficha por `slug`.
- Carrito persistente en cliente (Zustand) y checkout por transferencia bancaria con subida de comprobante (UploadThing) y correos transaccionales (Resend).
- Autenticación unificada (NextAuth v5 JWT) para `ADMIN`, `STAFF` y `CUSTOMER` (email/contraseña y WhatsApp OTP).
- Portal de cliente (`/cuenta`): pedidos, perfil, bitácora de acciones, zona de riesgo (GDPR) y aula virtual (`/cuenta/cursos`).
- Panel administrativo (`/admin`): órdenes, productos, categorías, proveedores, inventario, clientes, reseñas, prompts de producto, usuarios, métricas, exportación CSV, respaldo/restauración JSON, configuración del sitio (`SiteConfig`), constructor de página `Nosotros` y gestión LMS (cursos, módulos, lecciones, recursos privados, matrículas, analíticas).
- Internacionalización base (`es` por defecto y `en`) vía `next-intl`.

### Fuera del alcance (actualmente)
- Pasarelas de pago automáticas con tarjeta (Stripe/PayPal/MercadoPago).
- Envíos con cálculo automático de tarifas por paquetería o tracking en vivo.
- Suite de tests automatizados (unitarios / E2E aún no configurados en el repositorio).
- Multitienda (el esquema usa singletons `SiteConfig.id = 1` y `BusinessProfile.id = 1`).

## Métricas de éxito
- Tasa de conversión de órdenes creadas (`PENDIENTE`) a confirmadas (`CONFIRMADA` / `COMPLETADA`), visible en `/admin/metricas`.
- Tasa de finalización de cursos y progreso por estudiante en `/admin/lms/analytics`.
- Tiempo de respuesta en verificación de comprobantes (trazado en `OrderStatusHistory`).
- Reducción de soporte manual mediante portal `/cuenta` y FAQ/WhatsApp FAB configurables.

## Contexto institucional / restricciones del entorno
- Diseñado para despliegue serverless en **Vercel** + base de datos **Neon Serverless PostgreSQL** + almacenamiento **UploadThing** + caché/rate-limiting **Upstash Redis**.
- `vercel.json` desactiva auto-deploys desde `main` y `develop` (despliegue controlado manualmente).
- Compatible con Node.js `22.x || 24.x` (`package.json`).

## Referencias / productos similares analizados
| Producto / Referencia | Qué hace bien | Qué le falta / por qué no sirve tal cual |
|---|---|---|
| Templates en `template/1.0.10/` (`home_tasty_daily_platform`, `catalog_tasty_daily_platform`, `product_detail_tasty_daily_platform`, `checkout_tasty_daily_platform`, `emerald_noir`) | Referencia visual y de flujos de e-commerce y estética *Emerald Noir* (ADR-010). | Son maquetas estáticas; requerían adaptación a `SiteConfig` dinámico, Prisma y Next.js 16. |
| Plataformas SaaS (Shopify + Teachable) | Soluciones maduras por separado. | Costos recurrentes altos, poca flexibilidad para flujo de transferencia bancaria manual + LMS integrado en una sola base de datos. |
