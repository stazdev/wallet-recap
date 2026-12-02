import type { CoinActivity } from "./types";

/**
 * Symbols used by more than one coin in the list (case-insensitive), e.g. three
 * different "GROKTIMUS" tokens. Those rows show the coin's address to tell them apart.
 */
export function duplicateSymbols(coins: CoinActivity[]): Set<string> {
  const seen = new Map<string, number>();
  for (const c of coins) {
    const k = c.symbol.trim().toLowerCase();
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
}

/**
 * Short token address for telling same-named coins apart. Leads with 6 characters:
 * pump.fun addresses all end in "pump", so the start is where they differ.
 */
export const coinAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export const isDuplicate = (dupes: Set<string>, symbol: string) => dupes.has(symbol.trim().toLowerCase());
