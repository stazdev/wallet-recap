import "server-only";
import { pct, price, sol, times, usd } from "../format";
import { buildHealth } from "../health";
import { periodWindow } from "../periods";
import type { Recap, RecapCard } from "../types";
import { biggestMiss, deadCoins, diamondHands, fetchHoldings, fetchSnapshots, traderStats } from "./insights";
import { coinActivity, fetchPnl, fetchTrades, movesInPeriod, totals } from "./shared";
import { traderType } from "./traderType";
import { isBrandNew, listNames, moveCard, newWalletCard } from "./weekly";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** SOL sitting in old token accounts. Never fails the recap: undefined when we can't check. */
async function lockedLamports(address: string) {
  try {
    return (await buildHealth(address)).recoverableLamports;
  } catch (e) {
    console.error("locked SOL check failed", e);
    return undefined;
  }
}

/**
 * 2026 Wrapped, up to 10 cards:
 * year in numbers · net result · coins you traded · best trade · worst trade ·
 * biggest miss · diamond hands · the graveyard · locked SOL · trader type.
 * Net result uses all-time PnL totals until a year-only figure is computed from trades.
 */
export async function buildYearly(address: string, onProgress?: (done: number, total: number) => void): Promise<Recap> {
  const { from, to } = periodWindow("year");
  const [{ trades, truncated }, pnl, holdings, locked] = await Promise.all([
    fetchTrades(address, from, to, onProgress),
    fetchPnl(address),
    fetchHoldings(address),
    lockedLamports(address),
  ]);
  const t = totals(trades);
  const moves = movesInPeriod(trades, pnl);
  const coins = coinActivity(trades, pnl);
  const net = pnl.realizedUsd + pnl.unrealizedUsd;
  const symbolOf = (token: string) => pnl.tokens.get(token)?.symbol ?? `${token.slice(0, 4)}…`;

  const snaps = await fetchSnapshots([...coins.map((c) => c.address), ...holdings.map((h) => h.address), moves.best?.token, moves.worst?.token]);
  for (const c of coins) c.logo = snaps.get(c.address)?.logo;
  const logo = (token: string) => snaps.get(token)?.logo;

  const miss = biggestMiss(trades, snaps);
  const diamond = diamondHands(holdings, pnl, trades);
  const graveyard = deadCoins(coins, snaps);
  const type = traderType(traderStats(trades, holdings, !!miss));

  // A wallet with no history gets one friendly card, not "0 trades · $0 · The Explorer".
  if (isBrandNew(t.trades, holdings.length, pnl.totalTokens)) {
    return {
      address,
      period: "year",
      from: from.toISOString(),
      to: to.toISOString(),
      currency: "usd",
      cards: [newWalletCard()],
      totals: { netUsd: 0, trades: 0, tokensTouched: 0, volumeUsd: 0 },
      coins: [],
      truncated,
      generatedAt: new Date().toISOString(),
    };
  }

  const cards: RecapCard[] = [
    {
      id: "numbers",
      title: "Your year in numbers",
      value: `${t.trades.toLocaleString("en-US")} trades`,
      context: `${t.tokensTouched} coins, ${usd(t.volumeUsd)} total volume`,
    },
    {
      id: "net",
      title: "Net result",
      value: usd(net, { sign: true, estimate: true }),
      context: `${usd(pnl.realizedUsd, { sign: true })} from coins you sold, ${usd(pnl.unrealizedUsd, { sign: true })} on coins you still hold`,
    },
  ];
  if (coins.length)
    cards.push({
      id: "coins",
      title: "Coins you traded",
      value: `${t.tokensTouched} coin${t.tokensTouched === 1 ? "" : "s"}`,
      context: `${coins.length > 8 ? `Your top 8 of ${t.tokensTouched}` : "Every coin you touched"} this year`,
    });
  if (moves.best) cards.push(moveCard("best", "Best trade of the year", moves.best, logo(moves.best.token)));
  if (moves.worst) cards.push(moveCard("worst", "Worst trade of the year", moves.worst, logo(moves.worst.token)));

  if (miss) {
    const sym = symbolOf(miss.token);
    cards.push({
      id: "miss",
      title: "Biggest miss",
      value: usd(miss.missUsd),
      context: `You sold ${sym} at about ${price(miss.avgSellUsd)}. It's now ${price(miss.nowUsd)}, ${times(miss.multiple)} higher. That's what holding would have added.`,
      token: { address: miss.token, symbol: sym, logo: logo(miss.token) },
    });
  }

  if (diamond) {
    const h = diamond.holding;
    const since = diamond.since ? `since ${MONTHS[diamond.since.getUTCMonth()]}` : "since before 2026";
    cards.push({
      id: "diamond",
      title: "Diamond hands",
      value: usd(diamond.unrealizedUsd, { sign: true }),
      context: `You've held ${h.symbol} ${since}${diamond.pct ? ` and it's up ${pct(diamond.pct)}` : ""}. Worth ${usd(h.valueUsd)} today.`,
      token: { address: h.address, symbol: h.symbol, logo: logo(h.address) },
    });
  }

  if (graveyard?.length)
    cards.push({
      id: "graveyard",
      title: "The graveyard",
      value: `${graveyard.length} coin${graveyard.length === 1 ? "" : "s"}`,
      context: `${graveyard.length} of the ${coins.length} coins you touched this year ${graveyard.length === 1 ? "is" : "are"} now dead, including ${listNames(graveyard.map((g) => g.symbol))}.`,
    });

  if (locked && locked > 0)
    cards.push({
      id: "locked",
      title: "Locked SOL",
      value: sol(locked),
      context: "is sitting in old token accounts you don't use anymore. Closing them gives it back.",
      cta: { label: "Get it back", href: `/health/${address}#cleanup` },
    });

  // A trader type needs trades this year to mean anything.
  if (t.trades > 0) cards.push({ id: "type", title: "Your trader type", value: type.label, context: type.blurb });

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
