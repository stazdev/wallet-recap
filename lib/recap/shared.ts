import "server-only";
import pLimit from "p-limit";
import { getWalletPnl, getWalletTrades, num, type PnlAttributes, type TradeAttributes } from "../coingecko";
import { splitWindows } from "../periods";

export interface Trade {
  at: Date;
  kind: "buy" | "sell";
  /** The non-quote token the trade is about */
  token: string;
  amount: number;
  usd: number;
  tx?: string;
}

/**
 * Normalise a raw CoinGecko trade. Field names are best guesses until Day 1
 * fixtures confirm them — adjust here only, everything else uses `Trade`.
 */
export function toTrade(a: TradeAttributes): Trade | null {
  const kind = a.kind === "sell" ? "sell" : a.kind === "buy" ? "buy" : null;
  if (!kind || !a.block_timestamp) return null;
  const token = kind === "buy" ? a.to_token_address : a.from_token_address;
  const amount = kind === "buy" ? num(a.to_token_amount) : num(a.from_token_amount);
  if (!token) return null;
  return { at: new Date(a.block_timestamp), kind, token, amount, usd: num(a.volume_in_usd), tx: a.tx_hash };
}

/** Fetch all trades in [from, to] as ≤30-day windows, 3 windows at a time (client caps CG at 5). */
export async function fetchTrades(address: string, from: Date, to: Date, onWindow?: (done: number, total: number) => void) {
  const windows = splitWindows(from, to);
  const limit = pLimit(3);
  let done = 0;
  const chunks = await Promise.all(
    windows.map((w) =>
      limit(async () => {
        const raw = await getWalletTrades(address, w.from, w.to);
        onWindow?.(++done, windows.length);
        return raw;
      }),
    ),
  );
  return chunks
    .flat()
    .map((d) => toTrade(d.attributes))
    .filter((t): t is Trade => t !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

export interface TokenPnl {
  token: string;
  realizedUsd: number;
  unrealizedUsd: number;
  avgBuyUsd: number;
  avgSellUsd: number;
  buys: number;
  sells: number;
}

export async function fetchPnl(address: string): Promise<Map<string, TokenPnl>> {
  const rows = await getWalletPnl(address);
  const map = new Map<string, TokenPnl>();
  for (const r of rows) {
    const a: PnlAttributes = r.attributes;
    const token = a.token_address ?? r.id;
    map.set(token, {
      token,
      realizedUsd: num(a.realized_pnl_usd),
      unrealizedUsd: num(a.unrealized_pnl_usd),
      avgBuyUsd: num(a.average_buy_price_usd),
      avgSellUsd: num(a.average_sell_price_usd),
      buys: a.buy_count ?? 0,
      sells: a.sell_count ?? 0,
    });
  }
  return map;
}

/** Per-token result in the period: sell USD minus cost basis (avg buy price × amount sold). */
export function movesInPeriod(trades: Trade[], pnl: Map<string, TokenPnl>) {
  const byToken = new Map<string, { token: string; gainUsd: number; sellUsd: number }>();
  for (const t of trades) {
    if (t.kind !== "sell") continue;
    const cost = (pnl.get(t.token)?.avgBuyUsd ?? 0) * t.amount;
    const row = byToken.get(t.token) ?? { token: t.token, gainUsd: 0, sellUsd: 0 };
    row.gainUsd += t.usd - cost;
    row.sellUsd += t.usd;
    byToken.set(t.token, row);
  }
  const moves = [...byToken.values()].sort((a, b) => b.gainUsd - a.gainUsd);
  const first = moves[0];
  const last = moves.at(-1);
  return {
    best: first && first.gainUsd > 0 ? first : undefined,
    worst: last && last.gainUsd < 0 ? last : undefined,
    all: moves,
  };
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
