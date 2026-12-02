import "server-only";
import { pct, usd } from "../format";
import { periodWindow } from "../periods";
import type { Recap, RecapCard } from "../types";
import { coinActivity, fetchLogos, fetchPnl, fetchTrades, movesInPeriod, totals, type Move } from "./shared";

/**
 * Weekly recap (3–5 cards). Day 2 work:
 * - add holdings value change to netUsd (balances now vs 7d ago)
 * - "What changed" card from balances + 7d price change
 * - "New dead tokens" card from classify.ts
 * - quiet-week variant (never an empty screen)
 */
export async function buildWeekly(address: string): Promise<Recap> {
  return buildShortRecap(address, "week");
}

export const moveCard = (id: string, title: string, m: Move, logo?: string): RecapCard => ({
  id,
  title,
  value: usd(m.gainUsd, { sign: true }),
  context: `${m.symbol}: sold for ${usd(m.sellUsd)}${m.pct ? ` (that's ${pct(m.pct)})` : ""}`,
  token: { address: m.token, symbol: m.symbol, logo },
});

export async function buildShortRecap(address: string, period: "week" | "month"): Promise<Recap> {
  const { from, to } = periodWindow(period);
  const [{ trades, truncated }, pnl] = await Promise.all([fetchTrades(address, from, to), fetchPnl(address)]);
  const t = totals(trades);
  const moves = movesInPeriod(trades, pnl);
  const label = period === "week" ? "week" : "month";

  const cards: RecapCard[] = [
    {
      id: "net",
      title: `Your ${label} in one number`,
      value: usd(t.cashFlowUsd, { sign: true, estimate: true }),
      context: `${t.trades} trades across ${t.tokensTouched} tokens`,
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
      context: `${coins.length > 8 ? `Your top 8 of ${t.tokensTouched}` : "Every coin you touched"} this ${label}`,
    });
  if (moves.best) cards.push(moveCard("best", "Best move", moves.best, logos.get(moves.best.token)));
  if (moves.worst) cards.push(moveCard("worst", "Worst move", moves.worst, logos.get(moves.worst.token)));
  if (trades.length === 0)
    cards.push({ id: "quiet", title: `No trades this ${label}`, context: "TODO: show how your holdings moved instead" });

  return {
    address,
    period,
    from: from.toISOString(),
    to: to.toISOString(),
    currency: "usd",
    cards,
    totals: { netUsd: t.cashFlowUsd, trades: t.trades, tokensTouched: t.tokensTouched, volumeUsd: t.volumeUsd },
    coins,
    truncated,
    generatedAt: new Date().toISOString(),
  };
}
