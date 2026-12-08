# API.md — Ecommerce Premium

> Inventario de **Route Handlers HTTP** (`src/app/api/*`) y **Server Actions** (`src/actions/*`) implementados en el código.

## Convenciones generales
- **Route Handlers:** Bajo `/api/*` (excluidos del middleware de i18n en `src/proxy.ts`).
- **Server Actions:** Funciones `"use server"` invocadas directamente desde componentes de Next.js.
- **Formato de retorno (E-commerce base — `src/types/actions.ts`):**
  ```ts
  interface ActionResult {
    success: boolean;
    message?: string;
    error?: string;
    fieldErrors?: Record<string, string[]>;
    data?: any;
  }
  ```
- **Formato de retorno (LMS — `src/types/actions.ts`):**
  ```ts
  type LmsActionResult<T = void> =
    | { ok: true; data: T }
    | { ok: false; error: string };
  ```
- **Autenticación:** Cookie JWT de Auth.js v5 (`auth()`). Validación de roles mediante `src/lib/rbac.ts` y `src/lib/lms/access-guard.ts`.

---

## Route Handlers HTTP (`src/app/api/`)

### `GET / POST /api/auth/[...nextauth]`
- **Archivo:** [src/app/api/auth/[...nextauth]/route.ts](file:///home/nuser/code/ecommerce/src/app/api/auth/%5B...nextauth%5D/route.ts)
- **Descripción:** Endpoints estándar de Auth.js v5 (`handlers`). Gestiona login con `credentials` (Staff/Customer) y `whatsapp-otp`, cierre de sesión y lectura de sesión JWT.

### `POST /api/auth/whatsapp/send-otp`
- **Archivo:** [src/app/api/auth/whatsapp/send-otp/route.ts](file:///home/nuser/code/ecommerce/src/app/api/auth/whatsapp/send-otp/route.ts)
- **Auth requerida:** No (público, protegido por rate limit).
- **Rate limiting:** Upstash sliding window `5 req / 1 h` por IP (`whatsapp-otp_${ip}`).
- **Request:** `{ "phone": "string" }`
- **Response (200):** `{ "success": true }` (o `{ "success": true, "devMode": true }` si faltan variables de Meta).
- **Errores:** `400` (teléfono requerido), `404` (cliente no encontrado), `429` (rate limit excedido), `500` (error Meta Graph API / interno).
- **Efectos secundarios:** Elimina `OTPToken` previos del cliente, crea un PIN de 6 dígitos hasheado con `bcrypt` (TTL 10 min) y despacha plantilla `auth_otp` a Meta Graph API v20.0.

### `GET / POST /api/webhooks/whatsapp`
- **Archivo:** [src/app/api/webhooks/whatsapp/route.ts](file:///home/nuser/code/ecommerce/src/app/api/webhooks/whatsapp/route.ts)
- **Auth requerida:** `GET` valida `hub.verify_token === process.env.WHATSAPP_VERIFY_TOKEN` y devuelve `hub.challenge` (`200`) o `403`. `POST` recibe acuses de entrega de Meta y responde `EVENT_RECEIVED` (`200`).

### `GET /api/admin/export/[type]`
- **Archivo:** [src/app/api/admin/export/[type]/route.ts](file:///home/nuser/code/ecommerce/src/app/api/admin/export/%5Btype%5D/route.ts)
- **Auth requerida:** Sí — `ADMIN` o `STAFF` (`requireStaffSession()`).
- **Parámetros:** `type` ∈ `orders` | `customers` | `products`.
- **Response (200):** `text/csv; charset=utf-8` descargable (`Content-Disposition: attachment`).
- **Errores:** `400` (tipo inválido), `401`/redirección a `/login`, `500`.

### `GET / POST /api/uploadthing`
- **Archivo:** [src/app/api/uploadthing/route.ts](file:///home/nuser/code/ecommerce/src/app/api/uploadthing/route.ts) + [src/lib/uploadthing.ts](file:///home/nuser/code/ecommerce/src/lib/uploadthing.ts)
- **Endpoints de subida registrados (`ourFileRouter`):**
  - `productImage` (imagen `4MB`)
  - `receiptImage` (imagen `4MB`, público para invitados en checkout)
  - `profileImage` (imagen `4MB`)
  - `siteConfigImage` (imagen `4MB`)
  - `resumeFile` (PDF `8MB`)
  - `lessonResourceUploader` (PDF `2MB`, imagen `4MB`, video `512MB`, blob `64MB` — **solo `ADMIN`**, `acl: "private"`, persiste `LessonResource.fileKey` en `onUploadComplete`)
  - `courseThumbnailUploader` (imagen `4MB` — **solo `ADMIN`**, `acl: "private"`)

---

## Server Actions (`src/actions/`)

### Tienda y Cliente
| Archivo | Acción | Auth / Rol | Descripción |
|---|---|---|---|
| `checkout.ts` | `createOrderAction` | Público / Cliente | Crea/actualiza `Customer`, registra `Order` (`PENDIENTE`), descuenta stock y envía email `OrderPending`. |
| `customer-auth.ts` | `registerCustomerAction` | Público | Registra cuenta de cliente, hashea contraseña y dispara verificación por email. |
| `customer-account.ts` | `updateCustomerProfileAction`, `changeCustomerPasswordAction`, `clearCustomerBitacoraAction`, `requestAccountDeletionAction` | `CUSTOMER` | Gestión de perfil, cambio de contraseña, limpieza de bitácora y solicitud de baja GDPR. |
| `customer-review.ts` | `addReviewAction` | `CUSTOMER` | Crea reseña en estado `PENDING`. |

### Administración del E-commerce
| Archivo | Acciones | Permiso / Rol | Descripción |
|---|---|---|---|
| `admin-order.ts` | `updateOrderStatusAction` | `orders:write` (`ADMIN`/`STAFF`) | Actualiza estado, guarda `OrderStatusHistory` y ejecuta `autoEnrollCustomerToCourses` si `CONFIRMADA`/`COMPLETADA`. |
| `product.ts` | `createProductAction`, `updateProductAction`, `deleteProductAction`, `toggleProductActiveAction` | `products:write` (`ADMIN`) | CRUD de productos, imágenes y vinculación a cursos (`courseId`). |
| `category.ts` | `createCategoryAction`, `updateCategoryAction`, `toggleCategoryActiveAction`, `deleteCategoryAction`, `reorderCategoriesAction` | `categories:write` (`ADMIN`) | CRUD y reordenamiento de categorías jerárquicas. |
| `suppliers.ts` | `getSuppliers`, `createSupplier`, `updateSupplier`, `deleteSupplier` | `suppliers:write` (`ADMIN`) | Gestión de proveedores. |
| `inventory.ts` | `adjustStockAction`, `getInventoryMovements` | `inventory:write` (`ADMIN`/`STAFF`) | Ajustes de stock con registro en `InventoryMovement`. |
| `review.ts` | `moderateReviewAction` | `reviews:moderate` (`ADMIN`/`STAFF`) | Aprueba/rechaza reseñas, agrega respuesta y recalcula ratings del producto. |
| `prompt.ts` | `createPromptAction`, `updatePromptAction`, `togglePromptActiveAction`, `deletePromptAction`, `getPromptsAction` | `ADMIN` | Versionado de prompts por producto. |
| `customer-admin.ts` | `purgeCustomerAction` | `customers:write` (`ADMIN`) | Purga/anonimización GDPR de clientes. |
| `users.ts` | `getUsers`, `createUser`, `updateUser`, `deleteUser` | `users:manage` (`ADMIN`) | Gestión de cuentas `ADMIN`/`STAFF`. |
| `admin/site-config/actions.ts` | `updateSiteConfig` | `settings:write` (`ADMIN`) | Actualiza el singleton `SiteConfig` y revalida rutas. |
| `nosotros.ts` | `updateBusinessProfileAction`, CRUD de secciones (`create/update/toggle/reorder/deleteSection*`), CRUD de campos (`create/update/toggle/reorder/deleteField*`), `createSectionWithFieldsAction` | `ADMIN` | Constructor dinámico de `/nosotros`. |
| `database-manager.ts` | `exportDatabase`, `importDatabase`, `resetToInitialState`, `seedCatalogFromJSON`, `seedNosotrosFromJSON`, `seedPromptsFromJSON` | `ADMIN` | Respaldo, restauración y carga masiva de datos JSON. |

### Subsistema LMS (`src/actions/lms/`)
| Archivo | Acciones | Auth / Rol | Descripción |
|---|---|---|---|
| `course.actions.ts` | `createCourse`, `updateCourse`, `publishCourse`, `deleteCourse`, `createModule`, `updateModule`, `reorderModules`, `createLesson`, `updateLesson`, `importCoursesFromJson` | `ADMIN` | Gestión completa de cursos, módulos, lecciones e importación JSON. |
| `progress.actions.ts` | `markLessonComplete` | `CUSTOMER` matriculado | Registra `LessonProgress`, recalcula `CourseEnrollment.progress` y dispara certificado al 100%. |
| `resource.actions.ts` | `requestProtectedLessonResource` | `CUSTOMER` matriculado | Devuelve `ProtectedResourceResponse` con URL firmada de UploadThing (TTL 300s). |
| `resource.actions.ts` | `deleteLessonResource`, `replaceLessonResource` | `ADMIN` | Elimina o reemplaza archivos privados sincronizando UploadThing y DB. |
