/**
 * Contrato canónico discriminado para Server Actions.
 * Usar en todo nuevo módulo y migraciones progresivas.
 */
export type AppActionResult<T = void> =
  | { ok: true; data: T; message?: string }
  | {
      ok: false;
      error: string;
      code?: string;
      fieldErrors?: Record<string, string[]>;
    };

/**
 * Alias LMS — SPEC-LMS-CORE-001 v3.0 (compatible con AppActionResult<T>).
 */
export type LmsActionResult<T = void> = AppActionResult<T>;

/**
 * @deprecated Usar `AppActionResult<T>` en nuevos módulos.
 * Mantenido por retrocompatibilidad con Server Actions heredadas del e-commerce base.
 */
export interface ActionResult {
  success: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: any;
}
