import "server-only";
import { usd } from "../format";
import { periodWindow } from "../periods";
import type { Recap, RecapCard } from "../types";
import { fetchPnl, fetchTrades, movesInPeriod, totals } from "./shared";
import { traderType } from "./traderType";

/**
 * 2026 Wrapped (7–10 cards). Day 3 work:
 * - Biggest miss: (current price − avg sell price) × amount sold, via getTokenPrices
 * - Diamond hands: held all year and up (balances + PnL)
 * - Graveyard count from classify.ts
 * - Real TraderStats (hold times, blue-chip share, pool age)
 * - Locked SOL card → cleanup
 */
export async function buildYearly(address: string, onProgress?: (done: number, total: number) => void): Promise<Recap> {
  const { from, to } = periodWindow("year");
  const [trades, pnl] = await Promise.all([fetchTrades(address, from, to, onProgress), fetchPnl(address)]);
  const t = totals(trades);
  const moves = movesInPeriod(trades, pnl);

  let realized = 0;
  let unrealized = 0;
  for (const p of pnl.values()) {
    realized += p.realizedUsd;
    unrealized += p.unrealizedUsd;
  }

  const type = traderType({
    tokensTouched: t.tokensTouched,
    buys: trades.filter((x) => x.kind === "buy").length,
    sells: trades.filter((x) => x.kind === "sell").length,
    trades: t.trades,
    medianHoldHours: null,
    hasBiggestMiss: false,
    longHoldValueShare: 0,
    earlyBuyShare: null,
    blueChipShare: 0,
  });

  const cards: RecapCard[] = [
    { id: "numbers", title: "Your year in numbers", value: `${t.trades} trades`, context: `${t.tokensTouched} tokens, ${usd(t.volumeUsd)} total volume` },
    { id: "net", title: "Net result", value: usd(realized + unrealized, { sign: true, estimate: true }), context: `${usd(realized, { sign: true })} made or lost on sells, ${usd(unrealized, { sign: true })} still on paper` },
  ];
  if (moves.best) cards.push({ id: "best", title: "Best trade of the year", value: usd(moves.best.gainUsd, { sign: true }), token: { address: moves.best.token, symbol: "" } });
  if (moves.worst) cards.push({ id: "worst", title: "Worst trade of the year", value: usd(moves.worst.gainUsd, { sign: true }), token: { address: moves.worst.token, symbol: "" } });
  cards.push({ id: "type", title: "Your trader type", value: type.label, context: type.blurb });

  return {
    address,
    period: "year",
    from: from.toISOString(),
    to: to.toISOString(),
    currency: "usd",
    cards,
    totals: { netUsd: realized + unrealized, trades: t.trades, tokensTouched: t.tokensTouched, volumeUsd: t.volumeUsd },
    traderType: type.label,
    generatedAt: new Date().toISOString(),
  };
}
