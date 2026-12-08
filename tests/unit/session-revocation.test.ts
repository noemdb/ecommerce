import { describe, it, expect, vi, beforeEach } from "vitest";

const getMock = vi.fn();
const setMock = vi.fn();

vi.mock("@upstash/redis", () => ({
  Redis: vi.fn().mockImplementation(function () {
    return {
      get: getMock,
      set: setMock,
    };
  }),
}));

describe("session-revocation helper", () => {
  beforeEach(() => {
    vi.resetModules();
    getMock.mockReset();
    setMock.mockReset();
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  });

  it("records revocation timestamp in Redis with 7d TTL", async () => {
    const { revokeUserSession } = await import(
      "@/lib/security/session-revocation"
    );
    await revokeUserSession("user_123");
    expect(setMock).toHaveBeenCalledWith(
      "revoked_session:user_123",
      expect.any(Number),
      { ex: 60 * 60 * 24 * 7 }
    );
  });

  it("marks token as revoked when revocation timestamp >= tokenIssuedAtMs", async () => {
    getMock.mockResolvedValueOnce(2000);
    const { isSessionRevoked } = await import(
      "@/lib/security/session-revocation"
    );
    expect(await isSessionRevoked("user_123", 1500)).toBe(true);
  });

  it("keeps token valid when issued after revocation timestamp", async () => {
    getMock.mockResolvedValueOnce(1000);
    const { isSessionRevoked } = await import(
      "@/lib/security/session-revocation"
    );
    expect(await isSessionRevoked("user_123", 1500)).toBe(false);
  });

  it("returns false when Redis is not configured", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const { isSessionRevoked } = await import(
      "@/lib/security/session-revocation"
    );
    expect(await isSessionRevoked("user_123", 1500)).toBe(false);
  });
});
