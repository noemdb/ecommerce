import { z, type ZodTypeAny } from "zod";

export const emptyStringToNull = <T extends ZodTypeAny>(schema: T) =>
  z.preprocess((value) => value === "" ? null : value, schema);

export const optionalStringNullable = emptyStringToNull(z.string().optional().nullable());

/**
 * Elimina todo carácter no numérico de un número telefónico.
 */
export function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, "");
}

export const phoneDigitsSchema = z
  .string()
  .transform(normalizePhone)
  .pipe(
    z
      .string()
      .min(7, "El teléfono debe tener al menos 7 dígitos")
      .max(15, "El teléfono no puede exceder 15 dígitos")
  );
