import "server-only";
import pLimit from "p-limit";
import { getTokenLogos, getWalletPnl, getWalletTrades, num, type TradeAttributes } from "../coingecko";
import { splitWindows } from "../periods";
import type { CoinActivity } from "../types";

export interface Trade {
  at: Date;
  kind: "buy" | "sell";
  /** The token the trade is about (bought on a buy, sold on a sell) */
  token: string;
  amount: number;
  /** USD price of `token` at trade time */
  priceUsd: number;
  usd: number;
  pool: string;
  tx: string;
}

/** Normalise a raw CoinGecko trade. On a buy you receive `to_token`; on a sell you give `from_token`. */
export function toTrade(a: TradeAttributes): Trade | null {
  if ((a.kind !== "buy" && a.kind !== "sell") || !a.block_timestamp || a.is_anomalous) return null;
  const buy = a.kind === "buy";
  const token = buy ? a.to_token_address : a.from_token_address;
  if (!token) return null;
  return {
    at: new Date(a.block_timestamp),
    kind: a.kind,
    token,
    amount: num(buy ? a.to_token_amount : a.from_token_amount),
    priceUsd: num(buy ? a.price_to_in_usd : a.price_from_in_usd),
    usd: num(a.volume_in_usd),
    pool: a.pool_address,
    tx: a.tx_hash,
  };
}

/**
 * All trades in [from, to], fetched as ≤30-day windows, 3 windows at a time
 * (the client caps CoinGecko at 5 in flight). `truncated` = some window hit the page cap.
 */
export async function fetchTrades(address: string, from: Date, to: Date, onWindow?: (done: number, total: number) => void) {
  const windows = splitWindows(from, to);
  const limit = pLimit(3);
  let done = 0;
  const chunks = await Promise.all(
    windows.map((w) =>
      limit(async () => {
        const res = await getWalletTrades(address, w.from, w.to);
        onWindow?.(++done, windows.length);
        return res;
      }),
    ),
  );
  const trades = chunks
    .flatMap((c) => c.trades)
    .map(toTrade)
    .filter((t): t is Trade => t !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  return { trades, truncated: chunks.some((c) => c.truncated) };
}

export interface TokenPnl {
  token: string;
  symbol: string;
  name: string;
  realizedUsd: number;
  unrealizedUsd: number;
  avgBuyUsd: number;
  avgSellUsd: number;
  buys: number;
  sells: number;
  /** False when CoinGecko saw no buys (airdrop, transfer in): cost basis is unknown */
  hasCostBasis: boolean;
}

export interface PnlSummary {
  realizedUsd: number;
  unrealizedUsd: number;
  totalTokens: number;
  tokens: Map<string, TokenPnl>;
}

export async function fetchPnl(address: string): Promise<PnlSummary> {
  const res = await getWalletPnl(address);
  const tokens = new Map<string, TokenPnl>();
  for (const s of res.token_stats) {
    tokens.set(s.address, {
      token: s.address,
      symbol: s.symbol,
      name: s.name,
      realizedUsd: num(s.realized_pnl_usd),
      unrealizedUsd: num(s.unrealized_pnl_usd),
      avgBuyUsd: num(s.average_buy_price_usd),
      avgSellUsd: num(s.average_sell_price_usd),
      buys: s.total_buy_count,
      sells: s.total_sell_count,
      hasCostBasis: s.total_buy_count > 0 && num(s.average_buy_price_usd) > 0,
    });
  }
  return {
    realizedUsd: num(res.total_realized_pnl_usd),
    unrealizedUsd: num(res.total_unrealized_pnl_usd),
    totalTokens: res.total_tokens,
    tokens,
  };
}

export interface Move {
  token: string;
  symbol: string;
  gainUsd: number;
  sellUsd: number;
  /** gain as % of cost basis */
  pct: number;
}

/**
 * Per-token result in the period: sell USD minus cost basis (avg buy price × amount sold).
 * Tokens with no known cost basis are skipped, so a free airdrop never shows up as a "best trade".
 */
export function movesInPeriod(trades: Trade[], pnl: PnlSummary) {
  const byToken = new Map<string, Move & { costUsd: number }>();
  for (const t of trades) {
    if (t.kind !== "sell") continue;
    const p = pnl.tokens.get(t.token);
    if (!p?.hasCostBasis) continue;
    const cost = p.avgBuyUsd * t.amount;
    const row = byToken.get(t.token) ?? { token: t.token, symbol: p.symbol, gainUsd: 0, sellUsd: 0, costUsd: 0, pct: 0 };
    row.gainUsd += t.usd - cost;
    row.sellUsd += t.usd;
    row.costUsd += cost;
    byToken.set(t.token, row);
  }
  const moves: Move[] = [...byToken.values()]
    .map(({ costUsd, ...m }) => ({ ...m, pct: costUsd > 0 ? (m.gainUsd / costUsd) * 100 : 0 }))
    .sort((a, b) => b.gainUsd - a.gainUsd);
  const first = moves[0];
  const last = moves.at(-1);
  return {
    best: first && first.gainUsd > 0 ? first : undefined,
    worst: last && last.gainUsd < 0 ? last : undefined,
    all: moves,
  };
}

/** Per-coin activity in the period, most traded (by USD volume) first. Capped for payload size. */
export function coinActivity(trades: Trade[], pnl: PnlSummary, limit = 500): CoinActivity[] {
  const by = new Map<string, CoinActivity>();
  for (const t of trades) {
    const row =
      by.get(t.token) ??
      {
        address: t.token,
        symbol: pnl.tokens.get(t.token)?.symbol || `${t.token.slice(0, 4)}…`,
        buys: 0,
        sells: 0,
        buyUsd: 0,
        sellUsd: 0,
        volumeUsd: 0,
      };
    if (t.kind === "buy") {
      row.buys++;
      row.buyUsd += t.usd;
    } else {
      row.sells++;
      row.sellUsd += t.usd;
    }
    row.volumeUsd += t.usd;
    by.set(t.token, row);
  }
  return [...by.values()].sort((a, b) => b.volumeUsd - a.volumeUsd).slice(0, limit);
}

/** Logos for the given tokens. Never fails the recap: on any error you just get no logos. */
export async function fetchLogos(tokens: (string | undefined)[]): Promise<Map<string, string>> {
  const list = tokens.filter((t): t is string => !!t);
  if (!list.length) return new Map();
  try {
    return await getTokenLogos(list);
  } catch (e) {
    console.error("logo fetch failed", e);
    return new Map();
  }
}

export function totals(trades: Trade[]) {
  let buys = 0;
  let sells = 0;
  for (const t of trades) {
    if (t.kind === "buy") buys += t.usd;
    else sells += t.usd;
  }
  return {
    trades: trades.length,
    tokensTouched: new Set(trades.map((t) => t.token)).size,
    volumeUsd: buys + sells,
    /** Cash-flow part of the net result. Holdings value change is added by the caller. */
    cashFlowUsd: sells - buys,
  };
}
