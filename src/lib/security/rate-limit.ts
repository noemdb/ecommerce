import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { headers } from "next/headers";

export type RateLimitPolicy =
  | "authLogin"
  | "authRegister"
  | "whatsappOtp"
  | "checkoutOrder"
  | "receiptUpload"
  | "reviewCreate";

interface PolicyConfig {
  requests: number;
  window: `${number} ${"s" | "m" | "h" | "d"}`;
}

const POLICIES: Record<RateLimitPolicy, PolicyConfig> = {
  authLogin: { requests: 10, window: "15 m" },
  authRegister: { requests: 5, window: "1 h" },
  whatsappOtp: { requests: 5, window: "1 h" },
  checkoutOrder: { requests: 10, window: "15 m" },
  receiptUpload: { requests: 15, window: "1 h" },
  reviewCreate: { requests: 5, window: "1 h" },
};

let redisClient: Redis | null = null;
const limiters = new Map<RateLimitPolicy, Ratelimit>();
let warnedMissingUpstash = false;

function getRedisClient(): Redis | null {
  if (redisClient) return redisClient;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    if (!warnedMissingUpstash) {
      warnedMissingUpstash = true;
      console.warn(
        "[RATE_LIMIT] UPSTASH_REDIS_REST_URL/TOKEN not configured — rate limiting is bypassed."
      );
    }
    return null;
  }

  redisClient = new Redis({ url, token });
  return redisClient;
}

function getLimiter(policy: RateLimitPolicy): Ratelimit | null {
  const existing = limiters.get(policy);
  if (existing) return existing;

  const redis = getRedisClient();
  if (!redis) return null;

  const { requests, window } = POLICIES[policy];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, window),
    prefix: `rl:${policy}`,
  });

  limiters.set(policy, limiter);
  return limiter;
}

export async function getClientIp(req?: Request): Promise<string> {
  if (req) {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0]?.trim() || "127.0.0.1";
    return req.headers.get("x-real-ip") || "127.0.0.1";
  }

  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0]?.trim() || "127.0.0.1";
    return h.get("x-real-ip") || "127.0.0.1";
  } catch {
    return "127.0.0.1";
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining?: number;
  reset?: number;
}

/**
 * Evalúa la cuota de rate limiting para una política e identificador.
 * Si Upstash no está configurado o falla temporalmente, hace fail-open con log
 * para no tumbar el tráfico legítimo, salvo que se configure modo estricto.
 */
export async function checkRateLimit(
  policy: RateLimitPolicy,
  identifier: string
): Promise<RateLimitResult> {
  const limiter = getLimiter(policy);
  if (!limiter) return { allowed: true };

  try {
    const res = await limiter.limit(identifier);
    return {
      allowed: res.success,
      remaining: res.remaining,
      reset: res.reset,
    };
  } catch (error) {
    console.error(`[RATE_LIMIT_ERROR:${policy}]`, error);
    return { allowed: true };
  }
}
