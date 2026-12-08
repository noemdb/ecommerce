import { revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  SITE_CONFIG: "site-config",
  NOSOTROS: "nosotros",
  CATEGORIES: "categories",
  CATALOG: "catalog",
  product: (slug: string) => `product:${slug}`,
} as const;

/**
 * Invalida un tag de caché usando la firma de 2 argumentos de Next.js 16.
 * Usa `{ expire: 0 }` para expiración inmediata tras mutaciones administrativas.
 */
export function invalidateCacheTag(tag: string): void {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Puede fallar fuera del contexto de request de Next.js (ej. scripts/tests)
  }
}
