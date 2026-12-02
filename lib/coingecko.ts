import "server-only";
import pLimit from "p-limit";
import { cached, TTL } from "./cache";
import { env } from "./env";

const BASE = "https://pro-api.coingecko.com/api/v3";
const NETWORK = "solana";

/** Plan rule: at most 5 CoinGecko calls in flight at once. */
const limit = pLimit(5);
const MAX_RETRIES = 4;

export class CoinGeckoError extends Error {
  constructor(public status: number, public path: string, body: string) {
    super(`CoinGecko ${status} on ${path}: ${body.slice(0, 200)}`);
  }
}

type Query = Record<string, string | number | boolean | undefined>;

function buildUrl(path: string, query: Query = {}) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));
  return url;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Raw GET with retry on 429/5xx (exponential backoff + jitter) and the concurrency limit. */
export async function cgGet<T>(path: string, query?: Query): Promise<T> {
  const url = buildUrl(path, query);
  return limit(async () => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        headers: { "x-cg-pro-api-key": env.coingeckoKey(), accept: "application/json" },
        cache: "no-store",
      });
      if (res.ok) return (await res.json()) as T;
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= MAX_RETRIES) {
        throw new CoinGeckoError(res.status, path, await res.text());
      }
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait = retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt + Math.random() * 250;
      await sleep(wait);
    }
  });
}

const key = (...parts: (string | number | undefined)[]) => ["cg", ...parts].join(":");

// ---------- Response shapes ----------
// GeckoTerminal-style JSON:API. Exact attribute names get tightened once
// real Solana responses are saved in /fixtures (Day 1 task).
export interface JsonApi<A, M = Record<string, unknown>> {
  data: { id: string; type: string; attributes: A }[];
  included?: unknown[];
  meta?: M & { next_cursor?: string | null };
}

export interface PnlAttributes {
  token_address?: string;
  realized_pnl_usd?: string | number;
  unrealized_pnl_usd?: string | number;
  average_buy_price_usd?: string | number;
  average_sell_price_usd?: string | number;
  buy_count?: number;
  sell_count?: number;
  [k: string]: unknown;
}

export interface TradeAttributes {
  block_timestamp?: string;
  kind?: "buy" | "sell" | string;
  volume_in_usd?: string | number;
  from_token_address?: string;
  to_token_address?: string;
  from_token_amount?: string | number;
  to_token_amount?: string | number;
  tx_hash?: string;
  [k: string]: unknown;
}

export interface BalanceAttributes {
  token_address?: string;
  balance?: string | number;
  value_usd?: string | number;
  liquidity_usd?: string | number;
  [k: string]: unknown;
}

// ---------- Wallet endpoints ----------

/** All-time PnL per token. Paginates until a short page. */
export async function getWalletPnl(address: string) {
  return cached(key("pnl", address), TTL.walletPnl, async () => {
    const all: JsonApi<PnlAttributes>["data"] = [];
    for (let page = 1; page < 50; page++) {
      const res = await cgGet<JsonApi<PnlAttributes>>(`/onchain/wallets/${address}/pnl`, {
        networks: NETWORK,
        page,
        per_page: 300,
      });
      all.push(...res.data);
      if (res.data.length < 300) break;
    }
    return all;
  });
}

/**
 * Trades within one window (max 30 days per request). Follows meta.next_cursor.
 * `closed` windows (entirely in the past) are cached forever.
 */
export async function getWalletTrades(address: string, from: Date, to: Date) {
  const closed = to.getTime() < Date.now() - 60_000;
  const fromS = Math.floor(from.getTime() / 1000);
  const toS = Math.floor(to.getTime() / 1000);
  return cached(
    key("trades", address, fromS, toS),
    closed ? TTL.closedTrades : TTL.currentTrades,
    async () => {
      const all: JsonApi<TradeAttributes>["data"] = [];
      let cursor: string | undefined;
      for (let i = 0; i < 100; i++) {
        const res = await cgGet<JsonApi<TradeAttributes>>(
          `/onchain/networks/${NETWORK}/wallets/${address}/trades`,
          { from: fromS, to: toS, cursor },
        );
        all.push(...res.data);
        cursor = res.meta?.next_cursor ?? undefined;
        if (!cursor) break;
      }
      return all;
    },
  );
}

export async function getWalletBalances(address: string) {
  return cached(key("balances", address), TTL.balances, () =>
    cgGet<JsonApi<BalanceAttributes>>(`/onchain/wallets/${address}/balances`, { networks: NETWORK }),
  );
}

// ---------- Token endpoints ----------

export async function getTokenInfo(token: string) {
  return cached(key("info", token), TTL.tokenInfo, () =>
    cgGet<{ data: { attributes: Record<string, unknown> } }>(`/onchain/networks/${NETWORK}/tokens/${token}/info`),
  );
}

/** Batch token data (price, liquidity, volume). Chunks to 30 addresses per call. */
export async function getTokensMulti(tokens: string[]) {
  const chunks: string[][] = [];
  for (let i = 0; i < tokens.length; i += 30) chunks.push(tokens.slice(i, i + 30));
  const results = await Promise.all(
    chunks.map((c) =>
      cached(key("multi", c.join(",")), TTL.prices, () =>
        cgGet<JsonApi<Record<string, unknown>>>(`/onchain/networks/${NETWORK}/tokens/multi/${c.join(",")}`, {
          include: "top_pools",
        }),
      ),
    ),
  );
  return results.flatMap((r) => r.data);
}

export async function getTokenPrices(tokens: string[]) {
  return cached(key("price", tokens.join(",")), TTL.prices, () =>
    cgGet<{ data: { attributes: { token_prices: Record<string, string> } } }>(
      `/onchain/simple/networks/${NETWORK}/token_price/${tokens.join(",")}`,
      { include_24hr_price_change: true },
    ),
  );
}

export async function getPoolOhlcv(
  pool: string,
  timeframe: "day" | "hour" | "minute",
  opts: { aggregate?: number; before_timestamp?: number; limit?: number } = {},
) {
  return cached(key("ohlcv", pool, timeframe, JSON.stringify(opts)), TTL.tokenInfo, () =>
    cgGet<{ data: { attributes: { ohlcv_list: [number, number, number, number, number, number][] } } }>(
      `/onchain/networks/${NETWORK}/pools/${pool}/ohlcv/${timeframe}`,
      opts,
    ),
  );
}

export async function getSolPrice(vs: string[] = ["usd"]) {
  return cached(key("sol", vs.join(",")), TTL.prices, () =>
    cgGet<{ solana: Record<string, number> }>(`/simple/price`, { ids: "solana", vs_currencies: vs.join(",") }),
  );
}

/** Small helper: CoinGecko returns many numbers as strings. */
export const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
