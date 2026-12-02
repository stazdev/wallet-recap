import "server-only";
import { pct, usd } from "../format";
import { periodWindow, previousWindow } from "../periods";
import type { Recap, RecapCard } from "../types";
import { deadCoins, fetchHoldings, fetchSnapshots, holdingMoves } from "./insights";
import { coinActivity, fetchPnl, fetchTrades, movesInPeriod, totals, type Move } from "./shared";

/**
 * Weekly (and monthly) recap, 4–8 cards:
 * net result · what changed (or a quiet-period card) · [monthly: activity vs last month ·
 * most traded coin] · coins you traded · best move · worst move · coins that are already
 * dead (with a cleanup button).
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

/** No trades in the period, nothing held, and nothing ever traded: a fresh wallet. */
export const isBrandNew = (trades: number, holdings: number, everTraded: number) => trades === 0 && holdings === 0 && everTraded === 0;

/** One friendly card instead of zeros and a trader type for a wallet with no history. */
export const newWalletCard = (): RecapCard => ({
  id: "quiet",
  title: "Nothing here yet",
  value: "A fresh wallet",
  context: "This wallet hasn't traded or held any coins yet. Make your first trade and come back for your recap.",
});

/** "A, B and 3 more" */
export function listNames(names: string[], max = 2) {
  if (names.length <= max) return names.join(" and ");
  return `${names.slice(0, max).join(", ")} and ${names.length - max} more`;
}

export async function buildShortRecap(address: string, period: "week" | "month"): Promise<Recap> {
  const days = period === "week" ? 7 : 30;
  const label = period;
  const { from, to } = periodWindow(period);
  const prev = previousWindow(from, to);
  const [{ trades, truncated }, pnl, holdings, before] = await Promise.all([
    fetchTrades(address, from, to),
    fetchPnl(address),
    fetchHoldings(address),
    // Monthly compares with the 30 days before; that window is closed, so it caches.
    period === "month" ? fetchTrades(address, prev.from, prev.to) : Promise.resolve(null),
  ]);
  const t = totals(trades);
  const moves = movesInPeriod(trades, pnl);
  const coins = coinActivity(trades, pnl);

  // One batch for logos, prices, liquidity and main pools of everything we show.
  const snaps = await fetchSnapshots([...coins.map((c) => c.address), ...holdings.map((h) => h.address), moves.best?.token, moves.worst?.token]);
  for (const c of coins) c.logo = snaps.get(c.address)?.logo;
  const movers = await holdingMoves(holdings, snaps, days);

  // Net result = what you made or lost on sells (vs what you paid) + how the coins you
  // still hold moved in price. Plain "sold minus bought" would count every buy as a loss.
  const realized = moves.all.reduce((s, m) => s + m.gainUsd, 0);
  const onHoldings = movers.reduce((s, m) => s + m.changeUsd, 0);
  const net = realized + onHoldings;
  const heldValue = movers.reduce((s, m) => s + m.valueUsd, 0);
  const heldPct = heldValue - onHoldings > 0 ? (onHoldings / (heldValue - onHoldings)) * 100 : 0;

  const cards: RecapCard[] = [];
  const quiet = trades.length === 0;

  if (quiet && isBrandNew(trades.length, holdings.length, pnl.totalTokens)) {
    cards.push(newWalletCard());
  } else if (quiet) {
    const top = movers[0];
    cards.push({
      id: "quiet",
      title: `A quiet ${label}`,
      value: movers.length ? pct(heldPct) : "No trades",
      context: movers.length
        ? `No trades this ${label}. Your coins moved ${pct(heldPct)} (${usd(onHoldings, { sign: true, estimate: true })})${top ? `, led by ${top.symbol} ${pct(top.changePct)}` : ""}.`
        : `No trades this ${label}, and nothing you hold moved much.`,
    });
  } else {
    cards.push({
      id: "net",
      title: `Your ${label} in one number`,
      value: usd(net, { sign: true, estimate: true }),
      context:
        movers.length > 0
          ? `${usd(realized, { sign: true })} on what you sold, ${usd(onHoldings, { sign: true })} on what you still hold`
          : `${usd(realized, { sign: true })} on what you sold · ${t.trades} trades`,
    });
    const top = movers[0];
    if (top && Math.abs(top.changePct) >= 1) {
      const second = movers[1] && Math.abs(movers[1].changePct) >= 1 ? movers[1] : undefined;
      cards.push({
        id: "changed",
        title: "What changed",
        value: `${top.symbol} ${pct(top.changePct)}`,
        context: `Your ${top.symbol} is worth ${usd(top.valueUsd)}, ${usd(top.changeUsd, { sign: true })} this ${label}${second ? `. ${second.symbol} ${pct(second.changePct)}` : ""}.`,
        token: { address: top.address, symbol: top.symbol, logo: snaps.get(top.address)?.logo },
      });
    }
  }

  if (period === "month" && before && !quiet) {
    // Activity vs the 30 days before
    const prevT = totals(before.trades);
    const change = prevT.trades ? ((t.trades - prevT.trades) / prevT.trades) * 100 : null;
    cards.push({
      id: "activity",
      title: "Activity vs last month",
      value: change === null ? `${t.trades} trades` : `${pct(change)}`,
      context:
        change === null
          ? `${t.trades} trades across ${t.tokensTouched} coins. You didn't trade at all the month before.`
          : `${t.trades} trades across ${t.tokensTouched} coins, vs ${prevT.trades} trades across ${prevT.tokensTouched} coins the month before. ${
              change > 15 ? "Busier than usual." : change < -15 ? "A calmer month." : "About the same pace."
            }`,
    });

    // Most traded coin (coins are sorted by volume)
    const top = coins[0];
    if (top && coins.length > 1) {
      const share = t.volumeUsd ? (top.volumeUsd / t.volumeUsd) * 100 : 0;
      cards.push({
        id: "most",
        title: "Most traded coin",
        value: top.symbol,
        context: `${top.buys + top.sells} trades and ${usd(top.volumeUsd)} traded, ${Math.round(share)}% of everything you traded this month.`,
        token: { address: top.address, symbol: top.symbol, logo: top.logo },
      });
    }
  }

  if (coins.length)
    cards.push({
      id: "coins",
      title: "Coins you traded",
      value: `${t.tokensTouched} coin${t.tokensTouched === 1 ? "" : "s"}`,
      context: `${coins.length > 8 ? `Your top 8 of ${t.tokensTouched}` : "Every coin you touched"} this ${label}`,
    });
  if (moves.best) cards.push(moveCard("best", "Best move", moves.best, snaps.get(moves.best.token)?.logo));
  if (moves.worst) cards.push(moveCard("worst", "Worst move", moves.worst, snaps.get(moves.worst.token)?.logo));

  const dead = deadCoins(coins, snaps);
  if (dead?.length)
    cards.push({
      id: "dead",
      title: "Already dead",
      value: `${dead.length} coin${dead.length === 1 ? "" : "s"}`,
      context: `${listNames(dead.map((d) => d.symbol))} ${dead.length === 1 ? "has" : "have"} almost no one trading ${dead.length === 1 ? "it" : "them"} anymore, so ${dead.length === 1 ? "it's" : "they're"} hard to sell.`,
      cta: { label: "Clean up my wallet", href: `/health/${address}#cleanup` },
    });

  return {
    address,
    period,
    from: from.toISOString(),
    to: to.toISOString(),
    currency: "usd",
    cards,
    totals: { netUsd: net, trades: t.trades, tokensTouched: t.tokensTouched, volumeUsd: t.volumeUsd },
    coins,
    truncated,
    generatedAt: new Date().toISOString(),
  };
}
