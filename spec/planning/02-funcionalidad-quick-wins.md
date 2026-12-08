# Plan 02 — Funcionalidad a Medio Cerrar (Quick Wins — Prioridad P1)

**Objetivo:** Cerrar huecos funcionales con alto valor de negocio inmediato: integridad de estados de órdenes, consistencia entre stock y kardex, correos reales del LMS y cobertura i18n completa.
**Dependencias:** Ninguna (se beneficia de Vitest de `03-calidad-testing-dx.md`).

---

## 1. Máquina de Estados Explícita para `OrderStatus`

### Problema actual
[src/actions/admin-order.ts](file:///home/nuser/code/ecommerce/src/actions/admin-order.ts) solo valida `VALID_STATUSES.includes(status)`. Un operador puede pasar una orden `COMPLETADA` a `PENDIENTE`, o de `CANCELADA` a `CONFIRMADA` sin control ni trazabilidad de reglas.

### Diseño técnico
Crear un módulo puro de dominio `src/lib/orders/order-state-machine.ts`:

```ts
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDIENTE: ["VERIFICANDO", "CONFIRMADA", "CANCELADA", "RECHAZADA"],
  VERIFICANDO: ["CONFIRMADA", "RECHAZADA", "CANCELADA"],
  CONFIRMADA: ["EN_PROCESO", "COMPLETADA", "CANCELADA"],
  EN_PROCESO: ["COMPLETADA", "CANCELADA"],
  COMPLETADA: [], // estado terminal
  CANCELADA: [],  // estado terminal
  RECHAZADA: [],  // estado terminal
};
```

- Exponer helpers puros:
  - `canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean`
  - `getAllowedNextStatuses(current: OrderStatus): OrderStatus[]`
  - `shouldRestockOnTransition(from: OrderStatus, to: OrderStatus): boolean` (`true` cuando `to` es `CANCELADA` o `RECHAZADA` y `from` no era ya `CANCELADA`/`RECHAZADA`).
- En `updateOrderStatusAction`:
  - Leer el estado actual de la orden dentro de `prisma.$transaction`.
  - Si `!canTransitionOrder(currentOrder.status, nextStatus)`, retornar `{ success: false, error: "Transición de estado no permitida: ..." }`.
  - Enviar también los emails ya existentes en `src/lib/email/` (`OrderConfirmed`, `OrderRejected`) de forma no-bloqueante cuando corresponda.
- En la UI (`/admin/ordenes/[id]`): usar `getAllowedNextStatuses(order.status)` para deshabilitar opciones inválidas en el selector de estado.

### Archivos afectados
- `src/lib/orders/order-state-machine.ts` (nuevo)
- `src/actions/admin-order.ts`
- Componente selector de estado en `src/components/admin/` (consumir `getAllowedNextStatuses`)

---

## 2. Consistencia Automática de Kardex (`InventoryMovement`) y Reposición de Stock

### Problema actual
- `createOrderAction` ([src/actions/checkout.ts](file:///home/nuser/code/ecommerce/src/actions/checkout.ts)) descuenta `Product.stock`, pero **no crea** registros `InventoryMovement` (`SALIDA`).
- `updateOrderStatusAction` ([src/actions/admin-order.ts](file:///home/nuser/code/ecommerce/src/actions/admin-order.ts)) **no devuelve stock** ni registra `ENTRADA` cuando una orden pasa a `CANCELADA` o `RECHAZADA`.
- Resultado: el kardex en `/admin/inventario` no refleja las ventas reales ni las cancelaciones.

### Diseño técnico
1. **Al crear orden (`createOrderAction`):**
   - Dentro de la misma `prisma.$transaction`, tras el descuento condicional de `Product.stock` para ítems `type === "PRODUCT"`, insertar un `InventoryMovement`:
     - `type: "SALIDA"`
     - `quantity: item.quantity`
     - `stockBefore: product.stock` (capturado atómicamente o leído dentro de la transacción)
     - `stockAfter: product.stock - item.quantity`
     - `reason: "Venta — Orden creada"`
     - `reference: orderNumber`
2. **Al cancelar o rechazar orden (`updateOrderStatusAction`):**
   - Si `shouldRestockOnTransition(currentStatus, nextStatus)` es `true`:
     - Leer `order.items` con `product.type`.
     - Para cada ítem `PRODUCT`, incrementar `Product.stock` (y `ProductVariant.stock` si `variantId != null`).
     - Insertar `InventoryMovement`:
       - `type: "ENTRADA"`
       - `quantity: item.quantity`
       - `stockBefore` / `stockAfter` reales
       - `reason: nextStatus === "CANCELADA" ? "Reposición por orden cancelada" : "Reposición por orden rechazada"`
       - `reference: order.orderNumber`
3. **Protección contra doble reposición:** Garantizada por la máquina de estados (tanto `CANCELADA` como `RECHAZADA` son estados terminales).

### Archivos afectados
- `src/actions/checkout.ts`
- `src/actions/admin-order.ts`
- `docs/DOMAIN.md` (actualizar reglas de inventario)

---

## 3. Activación Real de Emails LMS (Matrícula y Certificado)

### Problema actual
[src/lib/lms/emails.ts](file:///home/nuser/code/ecommerce/src/lib/lms/emails.ts) contiene solo stubs con `console.log`, y la llamada en [src/actions/admin-order.ts](file:///home/nuser/code/ecommerce/src/actions/admin-order.ts#L57) está comentada.

### Diseño técnico
1. **Plantillas React Email** en `src/lib/email/templates/` (siguiendo el estilo de `OrderConfirmed.tsx`):
   - `CourseEnrolled.tsx`: nombre del cliente, título del curso(s), enlace directo a `${NEXT_PUBLIC_APP_URL}/cuenta/cursos/${course.slug}`, nota para invitados sobre cómo activar contraseña o entrar con WhatsApp OTP.
   - `CourseCertificateIssued.tsx`: título del curso, `verificationCode` y enlace al portal `/cuenta/cursos`.
2. **Implementación real en `src/lib/lms/emails.ts`:**
   - Reutilizar el cliente Resend y `EMAIL_FROM` de [src/lib/email/index.ts](file:///home/nuser/code/ecommerce/src/lib/email/index.ts).
   - Exportar `sendEnrollmentEmailsForOrder(orderId: string)` que consulte las matrículas recién creadas para esa orden (o reciba la lista de cursos matriculados retornada por `autoEnrollCustomerToCourses(orderId)`) para **no reenviar** correos duplicados si una orden ya estaba matriculada.
3. **Integración:**
   - Refactorizar `autoEnrollCustomerToCourses(orderId)` en [src/lib/lms/enrollment.ts](file:///home/nuser/code/ecommerce/src/lib/lms/enrollment.ts) para devolver `{ enrolledCourses: Array<{ courseId: string; title: string; slug: string }> }` (solo las nuevas matrículas).
   - Invocar `sendEnrollmentEmailsForOrder` en `updateOrderStatusAction` dentro de un `try/catch` no bloqueante.
   - Conectar `sendCertificateEmail` donde se emite `CourseCertificate` al llegar al 100% de progreso.

### Archivos afectados
- `src/lib/email/templates/CourseEnrolled.tsx` (nuevo)
- `src/lib/email/templates/CourseCertificateIssued.tsx` (nuevo)
- `src/lib/lms/emails.ts`
- `src/lib/lms/enrollment.ts`
- `src/actions/admin-order.ts`
- `src/actions/lms/progress.actions.ts`

---

## 4. Plan Sistemático para Completar i18n (`es` / `en`)

### Problema actual
[messages/es.json](file:///home/nuser/code/ecommerce/messages/es.json) y [messages/en.json](file:///home/nuser/code/ecommerce/messages/en.json) solo cubren 7 namespaces (`Header`, `Language`, `Auth`, `Hero`, `ProductCard`, `Checkout`, `CategoryBar`). El resto de pantallas tiene strings literales en español.

### Diseño técnico (Ejecución incremental por oleadas)
1. **Validación automática de paridad de claves:** Crear un script/test (`scripts/check-i18n.ts` o test Vitest) que compare recursivamente las claves de `messages/es.json` y `messages/en.json` y falle en CI si falta alguna clave o hay placeholders `{var}` desalineados.
2. **Oleada 1 — Tienda pública (máxima visibilidad):**
   - Namespaces: `Catalog`, `ProductDetail`, `Reviews`, `Cart`, `Footer`, `Legal`, `Nosotros`, `Common`.
   - Migrar componentes en `src/components/catalog/`, `src/components/cart/`, `src/components/layout/`.
3. **Oleada 2 — Portal Cliente (`/cuenta` + LMS):**
   - Namespaces: `Account`, `Orders`, `Profile`, `RiskZone`, `LmsPlayer`.
   - Migrar `src/app/[locale]/cuenta/**` y `src/components/cuenta/**`, `src/components/lms/**`.
4. **Oleada 3 — Panel Admin (`/admin`):**
   - Evaluar con producto si `/admin` requiere inglés; si sí, agregar namespace `Admin.*`; si no, documentar explícitamente en `docs/DECISIONS.md` que el backoffice es solo español para evitar sobrecarga de mantenimiento.

### Archivos afectados
- `messages/es.json`, `messages/en.json`
- Componentes públicos y de `/cuenta`
- Test de paridad i18n en `tests/unit/i18n-parity.test.ts`

---

## Plan de verificación (Track 02)
1. **Unit tests:**
   - `order-state-machine.test.ts`: matriz completa de transiciones permitidas y bloqueadas.
   - `i18n-parity.test.ts`: igualdad exacta de árbol de claves entre `es.json` y `en.json`.
2. **Integration tests / QA:**
   - Crear orden de 2 unidades → verificar `Product.stock` decrementado y 1 registro `InventoryMovement (SALIDA, reference: orderNumber)`.
   - Cancelar la orden → verificar `Product.stock` restaurado y 1 registro `InventoryMovement (ENTRADA, reference: orderNumber)`.
   - Intentar cambiar orden `CANCELADA` → `CONFIRMADA` → debe fallar con error de transición.
   - Confirmar orden con producto `SERVICE` vinculado a curso → verificar matrícula creada y llamada a Resend (mock en test / correo real en dev).
