import "server-only";
import { usd } from "../format";
import { periodWindow } from "../periods";
import type { Recap, RecapCard } from "../types";
import { coinActivity, fetchLogos, fetchPnl, fetchTrades, movesInPeriod, totals } from "./shared";
import { traderType } from "./traderType";
import { moveCard } from "./weekly";

/**
 * 2026 Wrapped (7–10 cards). Day 3 work:
 * - Biggest miss: (current price − avg sell price) × amount sold, via getTokenPrices
 * - Diamond hands: held all year and up (balances + PnL)
 * - Graveyard count from classify.ts
 * - Real TraderStats (hold times, blue-chip share, pool age)
 * - Locked SOL card → cleanup
 * Note: Net result uses all-time PnL totals until the year-only figure is computed from trades.
 */
export async function buildYearly(address: string, onProgress?: (done: number, total: number) => void): Promise<Recap> {
  const { from, to } = periodWindow("year");
  const [{ trades, truncated }, pnl] = await Promise.all([fetchTrades(address, from, to, onProgress), fetchPnl(address)]);
  const t = totals(trades);
  const moves = movesInPeriod(trades, pnl);
  const net = pnl.realizedUsd + pnl.unrealizedUsd;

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
    {
      id: "numbers",
      title: "Your year in numbers",
      value: `${t.trades} trades`,
      context: `${t.tokensTouched} tokens, ${usd(t.volumeUsd)} total volume`,
    },
    {
      id: "net",
      title: "Net result",
      value: usd(net, { sign: true, estimate: true }),
      context: `${usd(pnl.realizedUsd, { sign: true })} from tokens you sold, ${usd(pnl.unrealizedUsd, { sign: true })} on tokens you still hold`,
    },
  ];
  const coins = coinActivity(trades, pnl);
  const logos = await fetchLogos([...coins.map((c) => c.address), moves.best?.token, moves.worst?.token]);
  for (const c of coins) c.logo = logos.get(c.address);
  if (coins.length)
    cards.push({
      id: "coins",
      title: "Coins you traded",
      value: `${t.tokensTouched} coin${t.tokensTouched === 1 ? "" : "s"}`,
      context: `${coins.length > 8 ? `Your top 8 of ${t.tokensTouched}` : "Every coin you touched"} this year`,
    });
  if (moves.best) cards.push(moveCard("best", "Best trade of the year", moves.best, logos.get(moves.best.token)));
  if (moves.worst) cards.push(moveCard("worst", "Worst trade of the year", moves.worst, logos.get(moves.worst.token)));
  cards.push({ id: "type", title: "Your trader type", value: type.label, context: type.blurb });

  return {
    address,
    period: "year",
    from: from.toISOString(),
    to: to.toISOString(),
    currency: "usd",
    cards,
    totals: { netUsd: net, trades: t.trades, tokensTouched: t.tokensTouched, volumeUsd: t.volumeUsd },
    traderType: type.label,
    coins,
    truncated,
    generatedAt: new Date().toISOString(),
  };
}
