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

/**
 * `rotate` shifts the query param order. CoinGecko's CDN caches error responses
 * (including 500s) for ~60s per exact URL, so each retry uses a different order
 * to reach the origin instead of replaying the cached error.
 */
function buildUrl(path: string, query: Query = {}, rotate = 0) {
  const url = new URL(BASE + path);
  const entries = Object.entries(query).filter(([, v]) => v !== undefined);
  const r = entries.length ? rotate % entries.length : 0;
  for (const [k, v] of [...entries.slice(r), ...entries.slice(0, r)]) url.searchParams.set(k, String(v));
  return url;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Raw GET with retry on 429/5xx (exponential backoff + jitter) and the concurrency limit. */
export async function cgGet<T>(path: string, query?: Query): Promise<T> {
  return limit(async () => {
    for (let attempt = 0; ; attempt++) {
      const url = buildUrl(path, query, attempt);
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
// Wallet shapes below are confirmed against real Solana responses in /fixtures (2026-12-02).
// Numbers arrive as strings; use num() to read them.
type Num = string | null;

/** GeckoTerminal-style list response (used by token endpoints). */
export interface JsonApi<A, M = Record<string, unknown>> {
  data: { id: string; type: string; attributes: A }[];
  included?: unknown[];
  meta?: M & { next_cursor?: string | null };
}

/** One row of /onchain/wallets/{address}/pnl → data.attributes.token_stats[] */
export interface PnlTokenStat {
  network: string;
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  realized_pnl_usd: Num;
  unrealized_pnl_usd: Num;
  average_buy_price_usd: Num;
  average_sell_price_usd: Num;
  total_buy_count: number;
  total_sell_count: number;
  total_buy_token_amount: Num;
  total_sell_token_amount: Num;
  total_buy_usd: Num;
  total_sell_usd: Num;
}

export interface WalletPnl {
  wallet_address: string;
  total_realized_pnl_usd: Num;
  total_unrealized_pnl_usd: Num;
  total_tokens: number;
  token_stats: PnlTokenStat[];
}

/** One row of /onchain/networks/solana/wallets/{address}/trades → data[].attributes */
export interface TradeAttributes {
  pool_address: string;
  pool_dex: string;
  block_number: number;
  block_timestamp: string;
  tx_hash: string;
  tx_from_address: string;
  kind: "buy" | "sell";
  from_token_address: string;
  to_token_address: string;
  from_token_amount: Num;
  to_token_amount: Num;
  price_from_in_usd: Num;
  price_to_in_usd: Num;
  volume_in_usd: Num;
  is_anomalous: boolean;
}

/** One row of /onchain/wallets/{address}/balances → data.attributes.balances[] */
export interface WalletBalance {
  network: string;
  /** Native SOL uses the system program address 1111…1111 */
  address: string;
  token_type: "native" | "spl" | string;
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id: string | null;
  balance_raw: string;
  balance: Num;
  price_usd: Num;
  value_usd: Num;
  h24_price_change_percentage: Num;
  /** Liquidity of the token's pools */
  total_reserve_in_usd: Num;
}

export interface WalletBalances {
  wallet_address: string;
  total_value_usd: Num;
  total_holdings: number;
  balances: WalletBalance[];
}

type Single<A> = { data: { id: string; type: string; attributes: A } };

// ---------- Wallet endpoints ----------

const PNL_PAGE = 300;

/** All-time PnL. Pages through token_stats until a short page; totals come from page 1. */
export async function getWalletPnl(address: string): Promise<WalletPnl> {
  return cached(key("pnl", address), TTL.walletPnl, async () => {
    let first: WalletPnl | undefined;
    const stats: PnlTokenStat[] = [];
    for (let page = 1; page <= 50; page++) {
      const res = await cgGet<Single<WalletPnl>>(`/onchain/wallets/${address}/pnl`, {
        networks: NETWORK,
        page,
        per_page: PNL_PAGE,
      });
      first ??= res.data.attributes;
      const rows = res.data.attributes.token_stats ?? [];
      stats.push(...rows);
      if (rows.length < PNL_PAGE) break;
    }
    return { ...first!, token_stats: stats };
  });
}

/** Max pages per 30-day window (100 trades each). Very active bots hit this; result is then flagged truncated. */
const MAX_TRADE_PAGES = 100;

/**
 * Trades within one window (≤30 days; `from`/`to` are unix seconds). Follows meta.next_cursor.
 * Windows entirely in the past are cached forever.
 */
export async function getWalletTrades(
  address: string,
  from: Date,
  to: Date,
): Promise<{ trades: TradeAttributes[]; truncated: boolean }> {
  const closed = to.getTime() < Date.now() - 60_000;
  const fromS = Math.floor(from.getTime() / 1000);
  const toS = Math.floor(to.getTime() / 1000);
  return cached(
    key("trades", address, fromS, toS),
    closed ? TTL.closedTrades : TTL.currentTrades,
    async () => {
      const trades: TradeAttributes[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < MAX_TRADE_PAGES; i++) {
        const res = await cgGet<JsonApi<TradeAttributes>>(
          `/onchain/networks/${NETWORK}/wallets/${address}/trades`,
          { from: fromS, to: toS, cursor },
        );
        trades.push(...res.data.map((d) => d.attributes));
        cursor = res.meta?.next_cursor ?? undefined;
        if (!cursor) return { trades, truncated: false };
      }
      return { trades, truncated: true };
    },
  );
}

export async function getWalletBalances(address: string): Promise<WalletBalances> {
  return cached(key("balances", address), TTL.balances, async () => {
    const res = await cgGet<Single<WalletBalances>>(`/onchain/wallets/${address}/balances`, { networks: NETWORK });
    return res.data.attributes;
  });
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

/** What the recap needs to know about a coin right now. */
export interface TokenSnapshot {
  address: string;
  logo?: string;
  priceUsd: number | null;
  /** Liquidity across the coin's pools */
  reserveUsd: number;
  /** The coin's main pool, for price history */
  topPool?: string;
}

/**
 * Logo, price, liquidity and main pool per token, from tokens/multi (30 per call).
 * Cached 10 minutes per batch: fresh enough for a recap, cheap on repeat views.
 */
export async function getTokenSnapshots(tokens: string[]): Promise<Map<string, TokenSnapshot>> {
  const unique = [...new Set(tokens)].sort();
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 30) chunks.push(unique.slice(i, i + 30));
  const lists = await Promise.all(
    chunks.map((c) =>
      cached(key("snap", c.join(",")), TTL.walletPnl, async () => {
        type Attrs = { address?: string; image_url?: string | null; price_usd?: Num; total_reserve_in_usd?: Num };
        const res = await cgGet<{
          data: { id: string; attributes: Attrs; relationships?: { top_pools?: { data?: { id: string }[] } } }[];
        }>(`/onchain/networks/${NETWORK}/tokens/multi/${c.join(",")}`, { include: "top_pools" });
        return res.data.map((d): TokenSnapshot => {
          const a = d.attributes;
          const url = a.image_url;
          return {
            address: a.address ?? d.id.replace(/^solana_/, ""),
            logo: url && !url.includes("missing") ? url : undefined,
            priceUsd: a.price_usd == null ? null : num(a.price_usd) || null,
            reserveUsd: num(a.total_reserve_in_usd),
            topPool: d.relationships?.top_pools?.data?.[0]?.id.replace(/^solana_/, ""),
          };
        });
      }),
    ),
  );
  return new Map(lists.flat().map((t) => [t.address, t]));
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
  opts: { aggregate?: number; before_timestamp?: number; limit?: number; token?: string } = {},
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
