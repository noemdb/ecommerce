import { describe, it, expect, vi } from "vitest";
import { redactSensitiveData, logger } from "@/lib/logger";

describe("logger & sensitive data redaction", () => {
  it("redacts sensitive keys recursively while preserving safe fields", () => {
    const input = {
      orderId: "ord_123",
      password: "super-secret-password",
      nested: {
        authToken: "jwt-123",
        pin: "482910",
        authorization: "Bearer xyz",
        cookie: "session=abc",
        apiKey: "re_123",
        safeField: "ok",
      },
    };

    expect(redactSensitiveData(input)).toEqual({
      orderId: "ord_123",
      password: "[REDACTED]",
      nested: {
        authToken: "[REDACTED]",
        pin: "[REDACTED]",
        authorization: "[REDACTED]",
        cookie: "[REDACTED]",
        apiKey: "[REDACTED]",
        safeField: "ok",
      },
    });
  });

  it("serializes Error instances safely", () => {
    const err = new Error("DB timeout");
    const serialized = redactSensitiveData({ err }) as {
      err: { name: string; message: string };
    };
    expect(serialized.err.name).toBe("Error");
    expect(serialized.err.message).toBe("DB timeout");
  });

  it("emits logs without throwing", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    logger.info("TEST_EVENT", { ok: true, token: "hide-me" });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
