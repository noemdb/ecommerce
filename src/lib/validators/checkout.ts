import { z } from "zod";

export const checkoutSchema = z.object({
  // Personal Info
  name: z.string().min(3, "Nombre completo requerido"),
  email: z.string().email("Email inválido"),
  phone: z.string().min(10, "Teléfono inválido"),
  
  // Bank/Order Info
  bankName: z.string().min(1, "Selecciona tu banco"),
  paymentReference: z.string().min(4, "Referencia de pago requerida"),
  
  // Note: Comprobante will be handled as a URL/String after upload
  receiptUrl: z.string().min(1, "El comprobante de pago es obligatorio"),
});

export const checkoutItemSchema = z.object({
  productId: z.string().min(1, "Producto inválido"),
  variantId: z
    .string()
    .optional()
    .nullable()
    .transform((v) =>
      v && v.length > 0 && v !== "undefined" && v !== "null" ? v : null
    ),
  quantity: z.coerce
    .number()
    .int("La cantidad debe ser un número entero")
    .min(1, "La cantidad mínima es 1")
    .max(99, "La cantidad máxima por ítem es 99"),
});

export const checkoutItemsSchema = z
  .array(checkoutItemSchema)
  .min(1, "El carrito está vacío");

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type CheckoutItemInput = z.infer<typeof checkoutItemSchema>;
