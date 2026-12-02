import "server-only";
import { THRESHOLDS } from "../classify";
import { getPoolOhlcv, getTokenSnapshots, getWalletBalances, num, type TokenSnapshot } from "../coingecko";
import { displaySymbol, REAL_MINTS } from "../coins";
import type { CoinActivity } from "../types";
import type { PnlSummary, Trade } from "./shared";
import type { TraderStats } from "./traderType";

const DAY_MS = 86_400_000;
const NATIVE_SOL = "11111111111111111111111111111111";
const WSOL = REAL_MINTS.SOL;
const REAL = new Set(Object.values(REAL_MINTS));
const STABLES = new Set([REAL_MINTS.USDC, REAL_MINTS.USDT, REAL_MINTS.USDE, REAL_MINTS.PYUSD]);

/* ---------- Coin snapshots (logo, price, liquidity, main pool) ---------- */

/** Never fails the recap: on any error you get an empty map and the cards that need it are skipped. */
export async function fetchSnapshots(tokens: (string | undefined)[]): Promise<Map<string, TokenSnapshot>> {
  const list = tokens.filter((t): t is string => !!t);
  if (!list.length) return new Map();
  try {
    return await getTokenSnapshots(list);
  } catch (e) {
    console.error("snapshot fetch failed", e);
    return new Map();
  }
}

/** Dead = no price, or under $1,000 of liquidity. Well-known coins are never dead. */
export function isDeadCoin(address: string, snap: TokenSnapshot | undefined) {
  if (REAL.has(address)) return false;
  return !snap || !snap.priceUsd || snap.reserveUsd < THRESHOLDS.deadMaxLiquidity;
}

/** Coins from the list that are dead now. Undefined when we couldn't check (no snapshots). */
export function deadCoins(coins: CoinActivity[], snaps: Map<string, TokenSnapshot>) {
  if (!snaps.size) return undefined;
  return coins.filter((c) => isDeadCoin(c.address, snaps.get(c.address)));
}

/* ---------- Holdings ---------- */

export interface Holding {
  address: string;
  symbol: string;
  amount: number;
  valueUsd: number;
  priceUsd: number;
}

/** What the wallet holds now (worth $1+), biggest first. Native SOL is reported as wSOL. */
export async function fetchHoldings(address: string): Promise<Holding[]> {
  try {
    const b = await getWalletBalances(address);
    return b.balances
      .filter((x) => num(x.value_usd) >= 1)
      .map((x) => {
        const addr = x.address === NATIVE_SOL ? WSOL : x.address;
        return {
          address: addr,
          symbol: displaySymbol(x.symbol ?? `${addr.slice(0, 4)}…`, addr),
          amount: num(x.balance),
          valueUsd: num(x.value_usd),
          priceUsd: num(x.price_usd),
        };
      })
      .sort((a, b) => b.valueUsd - a.valueUsd);
  } catch (e) {
    console.error("balances fetch failed", e);
    return [];
  }
}

export interface Mover extends Holding {
  changePct: number;
  /** How much the holding's value changed from price alone over the period */
  changeUsd: number;
}

/**
 * Price change of the biggest holdings over the last `days` days, from daily candles of
 * each coin's main pool. Stablecoins are skipped (they don't move). One call per coin.
 */
export async function holdingMoves(holdings: Holding[], snaps: Map<string, TokenSnapshot>, days: number, limit = 5): Promise<Mover[]> {
  const top = holdings.filter((h) => !STABLES.has(h.address) && snaps.get(h.address)?.topPool).slice(0, limit);
  const moves = await Promise.all(
    top.map(async (h): Promise<Mover | null> => {
      try {
        const res = await getPoolOhlcv(snaps.get(h.address)!.topPool!, "day", { limit: days + 2, token: h.address });
        const candles = res.data.attributes.ohlcv_list; // newest first
        const past = candles[days]?.[4];
        if (!past || !h.priceUsd) return null;
        const changePct = (h.priceUsd / past - 1) * 100;
        return { ...h, changePct, changeUsd: h.valueUsd - h.valueUsd / (1 + changePct / 100) };
      } catch {
        return null;
      }
    }),
  );
  return moves.filter((m): m is Mover => m !== null).sort((a, b) => Math.abs(b.changeUsd) - Math.abs(a.changeUsd));
}

/* ---------- Biggest miss ---------- */

export interface Miss {
  token: string;
  avgSellUsd: number;
  nowUsd: number;
  soldAmount: number;
  /** What the sold tokens would be worth now, minus what they sold for */
  missUsd: number;
  multiple: number;
}

/**
 * A coin sold in the period that's now worth much more than the sale price.
 * Needs real liquidity (≥ $10k) so a thin, spiky price can't fake a "miss".
 */
export function biggestMiss(trades: Trade[], snaps: Map<string, TokenSnapshot>): Miss | undefined {
  const sold = new Map<string, { amount: number; usd: number }>();
  for (const t of trades) {
    if (t.kind !== "sell" || STABLES.has(t.token)) continue;
    const row = sold.get(t.token) ?? { amount: 0, usd: 0 };
    row.amount += t.amount;
    row.usd += t.usd;
    sold.set(t.token, row);
  }
  let best: Miss | undefined;
  for (const [token, s] of sold) {
    const snap = snaps.get(token);
    if (!snap?.priceUsd || snap.reserveUsd < 10_000 || !s.amount) continue;
    const avgSellUsd = s.usd / s.amount;
    const multiple = snap.priceUsd / avgSellUsd;
    const missUsd = (snap.priceUsd - avgSellUsd) * s.amount;
    if (multiple < 1.25 || missUsd < 1) continue;
    if (!best || missUsd > best.missUsd) best = { token, avgSellUsd, nowUsd: snap.priceUsd, soldAmount: s.amount, missUsd, multiple };
  }
  return best;
}

/* ---------- Diamond hands ---------- */

export interface Diamond {
  holding: Holding;
  unrealizedUsd: number;
  pct: number;
  /** First buy this year, or null when it was bought before the year started */
  since: Date | null;
}

/** First buy per token in the trades we have. */
function firstBuys(trades: Trade[]) {
  const first = new Map<string, Date>();
  for (const t of trades) if (t.kind === "buy" && !first.has(t.token)) first.set(t.token, t.at); // trades are oldest first
  return first;
}

/** The holding you've kept 90+ days that's up the most (at least +10% and +$5). */
export function diamondHands(holdings: Holding[], pnl: PnlSummary, trades: Trade[], now = new Date()): Diamond | undefined {
  const first = firstBuys(trades);
  let best: Diamond | undefined;
  for (const h of holdings) {
    if (h.valueUsd < 5 || STABLES.has(h.address)) continue;
    const unrealizedUsd = pnl.tokens.get(h.address)?.unrealizedUsd ?? 0;
    if (unrealizedUsd <= 0) continue;
    const since = first.get(h.address) ?? null;
    if (since && now.getTime() - since.getTime() < 90 * DAY_MS) continue;
    const cost = h.valueUsd - unrealizedUsd;
    const pct = cost > 0 ? (unrealizedUsd / cost) * 100 : 0;
    if (unrealizedUsd < 5 || pct < 10) continue; // only a real gain earns the card
    if (!best || unrealizedUsd > best.unrealizedUsd) best = { holding: h, unrealizedUsd, pct, since };
  }
  return best;
}

/* ---------- Trader type stats ---------- */

/** Numbers behind the trader-type label (see traderType.ts). */
export function traderStats(trades: Trade[], holdings: Holding[], hasBiggestMiss: boolean, now = new Date()): TraderStats {
  // Hold time: pair each sell with the oldest unmatched buy of the same coin.
  const open = new Map<string, number[]>();
  const holds: number[] = [];
  let volume = 0;
  let blueChip = 0;
  for (const t of trades) {
    volume += t.usd;
    if (REAL.has(t.token)) blueChip += t.usd;
    if (t.kind === "buy") open.set(t.token, [...(open.get(t.token) ?? []), t.at.getTime()]);
    else {
      const q = open.get(t.token);
      const bought = q?.shift();
      if (bought) holds.push((t.at.getTime() - bought) / 3_600_000);
    }
  }
  holds.sort((a, b) => a - b);
  const medianHoldHours = holds.length ? holds[Math.floor(holds.length / 2)] : null;

  // Share of today's value in coins held 6+ months (or bought before the period).
  const first = firstBuys(trades);
  const totalValue = holdings.reduce((s, h) => s + h.valueUsd, 0);
  const longValue = holdings
    .filter((h) => {
      const since = first.get(h.address);
      return !since || now.getTime() - since.getTime() >= 180 * DAY_MS;
    })
    .reduce((s, h) => s + h.valueUsd, 0);

  return {
    tokensTouched: new Set(trades.map((t) => t.token)).size,
    buys: trades.filter((t) => t.kind === "buy").length,
    sells: trades.filter((t) => t.kind === "sell").length,
    trades: trades.length,
    medianHoldHours,
    hasBiggestMiss,
    longHoldValueShare: totalValue ? longValue / totalValue : 0,
    holdingsValueUsd: totalValue,
    earlyBuyShare: null, // needs pool launch times; not fetched yet
    blueChipShare: volume ? blueChip / volume : 0,
  };
}
