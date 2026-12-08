# DOMAIN.md — Ecommerce Premium

> Lenguaje ubicuo y reglas de negocio extraídas directamente de `prisma/schema.prisma`, `src/actions/*` y `src/lib/*`.

## Glosario de dominio
| Término | Definición | Sinónimos a evitar |
|---|---|---|
| **User (Staff / Admin)** | Operador interno del sistema autenticado en la tabla `users` con rol `ADMIN` o `STAFF`. | No llamarlo "cliente" ni "comprador". |
| **Customer (Cliente)** | Comprador registrado o invitado en la tabla `customers`. Un invitado tiene `password: null`. | No confundirlo con `User`. |
| **Product (Producto / Servicio)** | Ítem vendible en el catálogo (`products`). Puede ser físico (`type: PRODUCT`) o servicio/curso digital (`type: SERVICE`). | No usar "artículo" o "curso" indistintamente para `Product`. |
| **Order (Orden / Pedido)** | Transacción de compra asociada a un comprobante de transferencia bancaria (`voucherUrl`, `referenceNumber`, `bankName`). | No llamarlo "factura" (no genera facturación fiscal). |
| **Course (Curso)** | Contenedor formativo del LMS (`courses`) organizado en `CourseModule` y `CourseLesson`, vinculable a un `Product` de tipo `SERVICE`. | No confundirlo con `Product`. |
| **Enrollment (Matrícula)** | Registro `CourseEnrollment` que autoriza a un `Customer` a consumir un `Course` (originado por una `Order`). | No llamarlo "suscripción". |
| **LessonResource (Recurso)** | Archivo multimedia protegido (`PDF`, `IMAGE`, `VIDEO`, `DOWNLOAD`) referenciado únicamente por `fileKey` de UploadThing. | Nunca referenciar por URL pública. |
| **SiteConfig** | Registro singleton (`id = 1`) con identidad visual, textos y banderas de visibilidad de la tienda. | No usar "settings" para referirse a `.env`. |
| **Nosotros (BusinessProfile)** | Perfil institucional (`BusinessProfile` + `ProfileSection` + `ProfileField`) que construye dinámicamente `/nosotros`. | No confundirlo con `SiteConfig`. |

## Entidades principales

### `Product` (y `ProductVariant`, `ProductImage`, `ProductPrompt`)
- **Descripción:** Ítem del catálogo con precio, precio promocional, stock, flags de merchandising (`isFeatured`, `isBestSeller`, `isMostSearched`, `isNew`) y ratings desnormalizados (`averageRating`, `totalReviews`).
- **Reglas de negocio asociadas:**
  - `slug` y `sku` son únicos globalmente; cada variante también tiene `sku` único.
  - Un producto con `type = SERVICE` puede vincularse a un `Course` mediante `courseId` y especificar duración estimada (`time`).
  - `ProductPrompt` guarda prompts versionados por producto para generación/asistencia de contenido.

### `Order` (y `OrderItem`, `OrderStatusHistory`)
- **Descripción:** Registro de compra por transferencia bancaria con snapshot de datos del cliente e ítems (`name`, `sku`, `price`, `quantity`).
- **Reglas de negocio asociadas:**
  - `orderNumber` se genera con formato `ORD-<timestamp>-<4 chars nanoid>`.
  - Al crearse una orden (`createOrderAction`), se hace `upsert` del `Customer` por email (si no existe, se crea como invitado con `password: null`) y se descuenta `Product.stock` dentro de la misma transacción.
  - Todo cambio de estado administrativo queda registrado en `OrderStatusHistory`.
  - Si el estado pasa a `CONFIRMADA`, se registra `confirmedById` con el `User.id` que confirmó.
  - Si el estado pasa a `CONFIRMADA` o `COMPLETADA`, se dispara `autoEnrollCustomerToCourses(orderId)` de forma idempotente (`upsert` sin sobrescribir progreso previo).

### `Customer` (y `OTPToken`, `CustomerAction`)
- **Descripción:** Cuenta o perfil de comprador, con soporte para verificación de email, verificación de teléfono por WhatsApp OTP, bloqueo administrativo (`isBlocked`) y auditoría de acciones (`CustomerAction`).
- **Reglas de negocio asociadas:**
  - Un cliente bloqueado (`isBlocked = true`) no puede iniciar sesión ni por email ni por WhatsApp OTP.
  - Los clientes pueden solicitar eliminación de cuenta (`DELETE_ACCOUNT_REQUEST` en `/cuenta/zona-riesgo`) y un `ADMIN` ejecuta la purga GDPR (`purgeCustomerAction`).

### `Course` / `CourseModule` / `CourseLesson` / `LessonResource` / `CourseEnrollment` / `LessonProgress` / `CourseCertificate`
- **Descripción:** Subsistema LMS integrado al e-commerce.
- **Reglas de negocio asociadas:**
  - La matrícula (`CourseEnrollment`) es única por par `(customerId, courseId)`.
  - `CourseEnrollment.progress` (0–100) se recalcula sobre lecciones y módulos publicados (`isPublished = true`). Al llegar a `100`, se marca `completedAt`.
  - El acceso a cualquier `LessonResource` exige matrícula activa (`getProtectedResourceUrl`) y devuelve una URL firmada válida por **300 segundos** (`RESOURCE_SIGNED_URL_TTL_SECONDS`).
  - `CourseCertificate` genera un `verificationCode` único público por `(customerId, courseId)`.

### `Review`
- **Descripción:** Reseña de producto sujeta a moderación (`PENDING` → `APPROVED` / `REJECTED`) con posible respuesta del administrador (`adminResponse`).
- **Reglas de negocio asociadas:**
  - Al moderar una reseña, se recalculan `Product.averageRating` y `Product.totalReviews`.

### `InventoryMovement`
- **Descripción:** Kardex de inventario (`ENTRADA`, `SALIDA`, `AJUSTE`) con `stockBefore`, `stockAfter`, `reason` y `reference`.

## Reglas de negocio globales
1. **Doble identidad separada:** `User` (`ADMIN`/`STAFF`) y `Customer` (`CUSTOMER`) viven en tablas distintas y tienen rutas aisladas (`/admin` vs. `/cuenta`).
2. **Idempotencia en matrículas LMS:** Confirmar o re-confirmar una orden nunca duplica ni resetea una matrícula existente (`upsert` con `update: {}`).
3. **Nunca persistir URLs públicas en el LMS:** Tanto `LessonResource.fileKey` como `Course.thumbnailKey` y `CourseCertificate.certificateKey` almacenan exclusivamente el `fileKey` privado de UploadThing.
4. **Trazabilidad:** Cambios de estado de órdenes se registran en `OrderStatusHistory`, eventos de clientes en `CustomerAction` y operaciones sensibles en `AuditLog`.

## Estados y transiciones

### Ciclo de vida de `OrderStatus`
```mermaid
stateDiagram-v2
    [*] --> PENDIENTE: Cliente envía checkout
    PENDIENTE --> VERIFICANDO: Staff revisa comprobante
    VERIFICANDO --> CONFIRMADA: Pago validado (auto-matrícula LMS)
    VERIFICANDO --> RECHAZADA: Comprobante inválido
    CONFIRMADA --> EN_PROCESO: Preparación / entrega
    EN_PROCESO --> COMPLETADA: Entrega finalizada (auto-matrícula LMS)
    PENDIENTE --> CANCELADA
    VERIFICANDO --> CANCELADA
    CONFIRMADA --> CANCELADA
```
*(Validado en servidor y UI por [src/lib/orders/order-state-machine.ts](file:///home/nuser/code/ecommerce/src/lib/orders/order-state-machine.ts): `COMPLETADA`, `CANCELADA` y `RECHAZADA` son estados terminales. Al pasar a `CANCELADA` o `RECHAZADA` desde un estado activo se repone el stock automáticamente y se registra un `InventoryMovement` `ENTRADA` con `reference = orderNumber`.)*

### Ciclo de vida de `ReviewStatus`
```mermaid
stateDiagram-v2
    [*] --> PENDING: Cliente envía reseña
    PENDING --> APPROVED: Admin/Staff aprueba (recalcula rating)
    PENDING --> REJECTED: Admin/Staff rechaza
```

## Casos límite conocidos
- **Compra como invitado de un curso (`SERVICE`):** `createOrderAction` siempre crea/actualiza un `Customer` por email (con `password: null`), por lo que `order.customerId` queda poblado y la matrícula automática funciona; el cliente deberá activar/crear contraseña o usar WhatsApp OTP para entrar a `/cuenta/cursos`.
- **Variante eliminada o manipulada en carrito persistido:** `createOrderAction` valida `productId`, `variantId` (`variant.productId === product.id`), precios (`variant.price` / `promoPrice` / `price`) y stock atómicamente desde Prisma dentro de la transacción; si algún ítem es inválido o sin stock suficiente, la orden se rechaza sin efectos parciales.
- **Reemplazo/borrado de recursos LMS:** Al eliminar un recurso se borra primero en UploadThing y luego en DB (para no dejar archivos huérfanos); al reemplazarlo se actualiza primero en DB y el borrado del archivo anterior es no-crítico (logueado en consola).
