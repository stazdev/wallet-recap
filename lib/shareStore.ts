import "server-only";
import { createHash } from "node:crypto";
import { cache } from "./cache";
import type { SharePayload } from "./share";

const TTL = 60 * 60 * 24 * 365; // a year: shared links should keep working
const ALPHABET = "0123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"; // no l, I or O, which look like 1 and 0

/** Field limits, so the store can't be used to park arbitrary data. */
const LIMITS: Record<keyof SharePayload, number> = { title: 60, value: 28, context: 150, period: 24, wallet: 16, symbol: 16, logo: 300 };

/** Keep only known fields, as trimmed strings within their limits. */
export function cleanShare(input: unknown): SharePayload | null {
  if (!input || typeof input !== "object") return null;
  const src = input as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, max] of Object.entries(LIMITS)) {
    const v = src[k];
    if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, max);
  }
  if (!out.title) return null;
  if (out.logo && !/^https:\/\/(coin-images\.coingecko\.com|assets\.geckoterminal\.com)\//.test(out.logo)) delete out.logo;
  return out as unknown as SharePayload;
}

/** Same card → same 8-character id, so sharing twice doesn't create two links. */
function idFor(card: SharePayload) {
  const bytes = createHash("sha256").update(JSON.stringify(card)).digest();
  let id = "";
  for (let i = 0; i < 8; i++) id += ALPHABET[bytes[i] % ALPHABET.length];
  return id;
}

export async function saveShare(card: SharePayload): Promise<string> {
  const id = idFor(card);
  await cache.set(`share:${id}`, card, TTL);
  return id;
}

export async function loadShare(id: string): Promise<SharePayload | null> {
  if (!/^[0-9A-Za-z]{8}$/.test(id)) return null;
  return cache.get<SharePayload>(`share:${id}`);
}
