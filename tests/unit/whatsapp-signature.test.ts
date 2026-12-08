import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { verifyWhatsAppSignature } from "@/lib/security/whatsapp-signature";

describe("verifyWhatsAppSignature", () => {
  const secret = "test_meta_app_secret_123456";
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });

  function sign(payload: string, key: string) {
    return (
      "sha256=" +
      crypto.createHmac("sha256", key).update(payload, "utf8").digest("hex")
    );
  }

  it("accepts a valid HMAC-SHA256 signature", () => {
    const header = sign(body, secret);
    expect(verifyWhatsAppSignature(body, header, secret)).toBe(true);
  });

  it("rejects when signature header is missing", () => {
    expect(verifyWhatsAppSignature(body, null, secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, "", secret)).toBe(false);
  });

  it("rejects when prefix sha256= is missing", () => {
    const hexOnly = crypto
      .createHmac("sha256", secret)
      .update(body, "utf8")
      .digest("hex");
    expect(verifyWhatsAppSignature(body, hexOnly, secret)).toBe(false);
  });

  it("rejects when payload is tampered by 1 byte", () => {
    const header = sign(body, secret);
    expect(verifyWhatsAppSignature(body + " ", header, secret)).toBe(false);
  });

  it("rejects when signed with wrong secret", () => {
    const header = sign(body, "wrong_secret");
    expect(verifyWhatsAppSignature(body, header, secret)).toBe(false);
  });

  it("rejects malformed hex signatures without throwing", () => {
    expect(verifyWhatsAppSignature(body, "sha256=not-valid-hex", secret)).toBe(
      false
    );
  });
});
