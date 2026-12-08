import { Redis } from "@upstash/redis";

const REVOCATION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 días (alineado con session.maxAge)
const KEY_PREFIX = "revoked_session:";

let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  redisClient = new Redis({ url, token });
  return redisClient;
}

/**
 * Registra una marca de revocación en Redis para invalidar sesiones JWT emitidas
 * antes del instante actual. Complementa la revalidación periódica contra DB en `src/auth.ts`.
 */
export async function revokeUserSession(userId: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  try {
    await redis.set(`${KEY_PREFIX}${userId}`, Date.now(), {
      ex: REVOCATION_TTL_SECONDS,
    });
  } catch (error) {
    console.error("[SESSION_REVOKE_ERROR]", error);
  }
}

/**
 * Comprueba si existe una revocación en Redis posterior al instante en que se emitió el token.
 */
export async function isSessionRevoked(
  userId: string,
  tokenIssuedAtMs: number
): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  try {
    const revokedAt = await redis.get<number>(`${KEY_PREFIX}${userId}`);
    if (typeof revokedAt === "number" && revokedAt >= tokenIssuedAtMs) {
      return true;
    }
    return false;
  } catch (error) {
    console.error("[SESSION_REVOKE_CHECK_ERROR]", error);
    return false;
  }
}
