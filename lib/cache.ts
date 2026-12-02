import "server-only";
import { Redis } from "@upstash/redis";
import { env } from "./env";

/** Cache times (build plan section 9), in seconds. 0 = keep forever. */
export const TTL = {
  tokenInfo: 60 * 60 * 24,
  walletPnl: 60 * 10,
  closedTrades: 60 * 60 * 24 * 7, // past windows can't change; a week keeps Redis from filling up
  currentTrades: 60 * 10, // matches the 10-minute rounding of window ends (lib/periods.ts)
  prices: 60,
  balances: 60,
} as const;

interface Store {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
}

/** Fallback for local dev when Upstash isn't configured. Lost on restart. */
class MemoryStore implements Store {
  private map = new Map<string, { value: unknown; expires: number }>();
  async get<T>(key: string) {
    const hit = this.map.get(key);
    if (!hit) return null;
    if (hit.expires && hit.expires < Date.now()) {
      this.map.delete(key);
      return null;
    }
    return hit.value as T;
  }
  async set<T>(key: string, value: T, ttl: number) {
    this.map.set(key, { value, expires: ttl ? Date.now() + ttl * 1000 : 0 });
  }
}

class RedisStore implements Store {
  constructor(private redis: Redis) {}
  async get<T>(key: string) {
    return (await this.redis.get<T>(key)) ?? null;
  }
  async set<T>(key: string, value: T, ttl: number) {
    if (ttl) await this.redis.set(key, value, { ex: ttl });
    else await this.redis.set(key, value);
  }
}

const globalForCache = globalThis as unknown as { __recapCache?: Store };

export const cache: Store =
  globalForCache.__recapCache ??
  (globalForCache.__recapCache =
    env.upstashUrl && env.upstashToken
      ? new RedisStore(new Redis({ url: env.upstashUrl, token: env.upstashToken }))
      : new MemoryStore());

export async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = await cache.get<T>(key);
  if (hit !== null) return hit;
  const value = await load();
  await cache.set(key, value, ttl);
  return value;
}
