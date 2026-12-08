import { describe, it, expect, vi, beforeEach } from "vitest";

const limitMock = vi.fn();

vi.mock("@upstash/redis", () => ({
  Redis: vi.fn().mockImplementation(function () {
    return {};
  }),
}));

vi.mock("@upstash/ratelimit", () => {
  const RatelimitMock = vi.fn().mockImplementation(function () {
    return { limit: limitMock };
  }) as unknown as {
    new (...args: unknown[]): { limit: typeof limitMock };
    slidingWindow: ReturnType<typeof vi.fn>;
  };
  RatelimitMock.slidingWindow = vi.fn().mockReturnValue("sliding-window");
  return { Ratelimit: RatelimitMock };
});

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(
    new Headers({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" })
  ),
}));

describe("rate-limit helper", () => {
  beforeEach(() => {
    vi.resetModules();
    limitMock.mockReset();
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  });

  it("extracts first client IP from x-forwarded-for", async () => {
    const { getClientIp } = await import("@/lib/security/rate-limit");
    const ip = await getClientIp();
    expect(ip).toBe("203.0.113.10");
  });

  it("returns allowed=true when quota is not exceeded", async () => {
    limitMock.mockResolvedValueOnce({
      success: true,
      remaining: 4,
      reset: Date.now() + 60_000,
    });
    const { checkRateLimit } = await import("@/lib/security/rate-limit");
    const res = await checkRateLimit("authLogin", "ip:203.0.113.10");
    expect(res.allowed).toBe(true);
    expect(res.remaining).toBe(4);
  });

  it("returns allowed=false when quota is exceeded", async () => {
    limitMock.mockResolvedValueOnce({
      success: false,
      remaining: 0,
      reset: Date.now() + 60_000,
    });
    const { checkRateLimit } = await import("@/lib/security/rate-limit");
    const res = await checkRateLimit("checkoutOrder", "ip:203.0.113.10");
    expect(res.allowed).toBe(false);
    expect(res.remaining).toBe(0);
  });

  it("bypasses cleanly when Upstash env vars are absent", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const { checkRateLimit } = await import("@/lib/security/rate-limit");
    const res = await checkRateLimit("authRegister", "ip:127.0.0.1");
    expect(res.allowed).toBe(true);
  });
});
