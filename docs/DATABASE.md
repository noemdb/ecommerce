# DATABASE.md — Ecommerce Premium

> Fuente de verdad del esquema: [prisma/schema.prisma](file:///home/nuser/code/ecommerce/prisma/schema.prisma).

## Motor y convenciones
- **Motor:** PostgreSQL serverless en **Neon** (`DATABASE_URL` pooled + `DIRECT_URL` directa).
- **ORM / Driver:** Prisma `5.22.0` con `previewFeatures = ["driverAdapters"]` (`@prisma/adapter-neon` + `@neondatabase/serverless` + `ws` en [src/lib/prisma.ts](file:///home/nuser/code/ecommerce/src/lib/prisma.ts)).
- **Convenciones de nombres:**
  - Modelos Prisma en `PascalCase` singular (`OrderItem`, `CourseEnrollment`).
  - Tablas físicas mapeadas en `snake_case` plural vía `@@map("...")` (`order_items`, `course_enrollments`), salvo singletons (`site_config`, `business_profile`).
  - Columnas en `camelCase` (por defecto de Prisma).
  - IDs: `cuid()` en todas las entidades excepto singletons (`SiteConfig.id = 1`, `BusinessProfile.id = 1`).

## Diagrama entidad-relación
```mermaid
erDiagram
    User ||--o{ Order : confirms
    User ||--o{ AuditLog : performs
    Customer ||--o{ Order : places
    Customer ||--o{ Review : writes
    Customer ||--o{ OTPToken : has
    Customer ||--o{ CustomerAction : logs
    Customer ||--o{ CourseEnrollment : enrolls
    Customer ||--o{ LessonProgress : tracks
    Customer ||--o{ CourseCertificate : earns

    Category ||--o{ Category : parent
    Category ||--o{ Product : contains
    Supplier ||--o{ Product : supplies
    Product ||--o{ ProductImage : has
    Product ||--o{ ProductVariant : has
    Product ||--o{ ProductPrompt : has
    Product ||--o{ InventoryMovement : logs
    Product ||--o{ Review : receives
    Product ||--o{ OrderItem : referenced_in

    Order ||--o{ OrderItem : contains
    Order ||--o{ OrderStatusHistory : tracks
    Order ||--o{ AuditLog : audited_by
    Order ||--o{ CourseEnrollment : originates

    Course ||--o{ Product : sold_as
    Course ||--o{ CourseModule : contains
    CourseModule ||--o{ CourseLesson : contains
    CourseLesson ||--o{ LessonResource : attaches
    CourseLesson ||--o{ LessonProgress : tracks
    Course ||--o{ CourseEnrollment : has
    Course ||--o{ CourseCertificate : issues

    ProfileSection ||--o{ ProfileField : contains
```

## Resumen de tablas (25 modelos)

### Identidad y Auditoría
| Tabla (`@@map`) | Modelo | Claves e índices clave | Propósito |
|---|---|---|---|
| `users` | `User` | `email` (unique), `role` | Staff y administradores (`ADMIN`, `STAFF`). |
| `customers` | `Customer` | `email` (unique), `isBlocked`, `isEmailVerified` | Clientes registrados e invitados (`password` nullable). |
| `otp_tokens` | `OTPToken` | `customerId`, `phone` | PINs hasheados de WhatsApp OTP con expiración y bandera `used`. |
| `customer_actions` | `CustomerAction` | `customerId`, `createdAt` | Bitácora de actividad del cliente (`LOGIN`, `LOGOUT`, `REGISTER`, etc.). |
| `audit_logs` | `AuditLog` | `(entity, entityId)`, `performedById`, `createdAt` | Auditoría administrativa con payload `changes: Json`. |

### Catálogo e Inventario
| Tabla (`@@map`) | Modelo | Claves e índices clave | Propósito |
|---|---|---|---|
| `categories` | `Category` | `slug` (unique), `parentId`, `isActive` | Categorías jerárquicas con orden manual. |
| `suppliers` | `Supplier` | `rif` (unique), `isActive` | Proveedores y términos comerciales. |
| `products` | `Product` | `slug` (unique), `sku` (unique), `categoryId`, `courseId`, `stock` | Productos (`PRODUCT`) y servicios/cursos (`SERVICE`) con ratings cacheados. |
| `product_images` | `ProductImage` | `productId` | Galería ordenada con bandera `isPrimary`. |
| `product_variants` | `ProductVariant` | `sku` (unique), `productId` | Variantes (talla/color/etc.) con precio y stock opcionales. |
| `product_prompts` | `ProductPrompt` | `productId`, `isActive` | Historial versionado de prompts por producto. |
| `inventory_movements` | `InventoryMovement` | `productId`, `type`, `createdAt` | Kardex de `ENTRADA`, `SALIDA` y `AJUSTE`. |
| `reviews` | `Review` | `productId`, `status`, `rating` | Reseñas moderables con `adminResponse`. |

### Ventas y Configuración
| Tabla (`@@map`) | Modelo | Claves e índices clave | Propósito |
|---|---|---|---|
| `orders` | `Order` | `orderNumber` (unique), `customerId`, `status`, `createdAt` | Pedidos por transferencia bancaria (`voucherUrl`, `referenceNumber`). |
| `order_items` | `OrderItem` | `orderId`, `productId` | Snapshot de ítems comprados. |
| `order_status_history` | `OrderStatusHistory` | `orderId` | Línea de tiempo de estados de la orden. |
| `site_config` | `SiteConfig` | `id = 1` (singleton) | Branding, colores, textos, WhatsApp y toggles de secciones. |
| `business_profile` | `BusinessProfile` | `id = 1` (singleton) | Datos principales de la página `/nosotros`. |
| `profile_sections` | `ProfileSection` | `slug` (unique), `(isPublished, isVisible, order)` | Secciones dinámicas de `/nosotros`. |
| `profile_fields` | `ProfileField` | `(sectionId, isVisible, order)` | Campos tipados (`TEXT`, `HTML`, `IMAGE_URL`, `LINK`, `DATE`, `NUMBER`). |

### Subsistema LMS
| Tabla (`@@map`) | Modelo | Claves e índices clave | Propósito |
|---|---|---|---|
| `courses` | `Course` | `slug` (unique), `(isPublished, isActive)` | Cursos con `thumbnailKey` privado. |
| `course_modules` | `CourseModule` | `(courseId, position)` | Módulos ordenados (cascade delete). |
| `course_lessons` | `CourseLesson` | `@@unique([moduleId, slug])`, `(moduleId, position)` | Lecciones con HTML enriquecido y bandera `isPreview`. |
| `lesson_resources` | `LessonResource` | `fileKey` (unique), `lessonId` | Recursos privados (`PDF`, `IMAGE`, `VIDEO`, `DOWNLOAD`). |
| `course_enrollments` | `CourseEnrollment` | `@@unique([customerId, courseId])` | Matrícula originada por `orderId` + caché `progress` (0–100). |
| `lesson_progress` | `LessonProgress` | `@@unique([customerId, lessonId])` | Completitud y `watchedSec` por lección. |
| `course_certificates` | `CourseCertificate` | `@@unique([customerId, courseId])`, `verificationCode` (unique) | Certificados emitidos con `certificateKey` y código verificable. |

## Schemas de validación (Zod)
Los schemas reales viven en el código fuente (evitando duplicación manual):
- Autenticación, categorías, checkout, filtros, productos, prompts y reseñas: `src/lib/validators/*.ts`
- Configuración del sitio: [src/lib/site-config/site-config-schema.ts](file:///home/nuser/code/ecommerce/src/lib/site-config/site-config-schema.ts)
- LMS completo (cursos, módulos, lecciones, progreso, recursos y certificados): [src/lib/lms/schemas/lms.schemas.ts](file:///home/nuser/code/ecommerce/src/lib/lms/schemas/lms.schemas.ts)
- Variables de entorno: [src/lib/env.ts](file:///home/nuser/code/ecommerce/src/lib/env.ts)

## Estrategia de migraciones y semillas
- **Migraciones:** Prisma Migrate en `prisma/migrations/`:
  - `20260413000532_extend_site_config`
  - `20260424015501_add_product_type_and_time`
  - `20260425073034_add_nosotros_profile_models`
  - `20260501192257_add_lms_core`
- **Despliegue:** `npm run build` ejecuta `npx prisma generate && npx prisma migrate deploy && next build`.
- **Seeds:** `npm run db:seed` (`prisma/seed.ts`) + datasets temáticos en `prisma/customSeed/` (`default`, `biologia`, `papercraffting`, `reposteria`) e importación/exportación JSON desde `/admin/backup` (`src/actions/database-manager.ts`).

## Datos sensibles y retención
- **Credenciales y tokens:** `User.password`, `Customer.password`, `OTPToken.pinHash` (almacenados con hash `bcryptjs`), `emailVerifyToken`, `resetPasswordToken`.
- **PII:** `Customer` (`name`, `email`, `phone`, `idDoc`, `address`), `Order` (`customerName`, `customerEmail`, `customerPhone`, `bankName`, `accountHolder`, `referenceNumber`, `voucherUrl`), `CustomerAction` (`ip`, `userAgent`).
- **Política de borrado (GDPR):** El cliente solicita eliminación desde `/cuenta/zona-riesgo` (`requestAccountDeletionAction`) y un `ADMIN` ejecuta `purgeCustomerAction` (`src/actions/customer-admin.ts`).
