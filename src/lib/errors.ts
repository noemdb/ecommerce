import { ZodError } from "zod";
import type { AppActionResult } from "@/types/actions";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "No autorizado") {
    super(message, "UNAUTHORIZED");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "No encontrado") {
    super(message, "NOT_FOUND");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Sin permisos") {
    super(message, "FORBIDDEN");
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflicto de datos") {
    super(message, "CONFLICT");
  }
}

function getPrismaErrorCode(error: unknown): string | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return null;
}

/**
 * Traduce errores de dominio, Zod y Prisma a un `AppActionResult` seguro
 * sin exponer stack traces ni detalles internos al cliente.
 */
export function handleActionError(
  error: unknown,
  fallbackMessage = "Error interno del servidor"
): Extract<AppActionResult<never>, { ok: false }> {
  if (error instanceof AppError) {
    return {
      ok: false,
      error: error.message,
      code: error.code,
    };
  }

  if (error instanceof ZodError) {
    const fieldErrors = error.flatten().fieldErrors as Record<string, string[]>;
    return {
      ok: false,
      error: error.issues[0]?.message || "Datos inválidos",
      code: "VALIDATION_ERROR",
      fieldErrors,
    };
  }

  const prismaCode = getPrismaErrorCode(error);
  if (prismaCode === "P2002") {
    return {
      ok: false,
      error: "Ya existe un registro con ese valor único",
      code: "CONFLICT",
    };
  }
  if (prismaCode === "P2025") {
    return {
      ok: false,
      error: "Registro no encontrado",
      code: "NOT_FOUND",
    };
  }
  if (prismaCode === "P2003") {
    return {
      ok: false,
      error: "Referencia inválida o registro asociado inexistente",
      code: "INVALID_REFERENCE",
    };
  }

  return {
    ok: false,
    error: fallbackMessage,
    code: "INTERNAL_ERROR",
  };
}
