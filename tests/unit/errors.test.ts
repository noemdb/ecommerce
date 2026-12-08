import { describe, it, expect } from "vitest";
import { z } from "zod";
import {
  ForbiddenError,
  NotFoundError,
  handleActionError,
} from "@/lib/errors";

describe("handleActionError", () => {
  it("maps AppError subclasses preserving code and message", () => {
    expect(handleActionError(new ForbiddenError("Solo ADMIN"))).toEqual({
      ok: false,
      error: "Solo ADMIN",
      code: "FORBIDDEN",
    });
    expect(handleActionError(new NotFoundError())).toEqual({
      ok: false,
      error: "No encontrado",
      code: "NOT_FOUND",
    });
  });

  it("maps ZodError with VALIDATION_ERROR code and fieldErrors", () => {
    const schema = z.object({ email: z.string().email("Email inválido") });
    const parsed = schema.safeParse({ email: "bad" });
    if (parsed.success) throw new Error("Expected failure");

    const res = handleActionError(parsed.error);
    expect(res.ok).toBe(false);
    expect(res.code).toBe("VALIDATION_ERROR");
    expect(res.error).toBe("Email inválido");
    expect(res.fieldErrors?.email).toBeDefined();
  });

  it("maps known Prisma error codes cleanly", () => {
    expect(handleActionError({ code: "P2002" })).toMatchObject({
      ok: false,
      code: "CONFLICT",
    });
    expect(handleActionError({ code: "P2025" })).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(handleActionError({ code: "P2003" })).toMatchObject({
      ok: false,
      code: "INVALID_REFERENCE",
    });
  });

  it("hides internal error messages for unknown exceptions", () => {
    const res = handleActionError(new Error("SENSITIVE_DB_CONNECTION_STRING"));
    expect(res).toEqual({
      ok: false,
      error: "Error interno del servidor",
      code: "INTERNAL_ERROR",
    });
  });
});
