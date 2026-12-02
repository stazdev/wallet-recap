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

/**
 * Real mints of well-known coins (checked against CoinGecko, 2026-12-02). Scam tokens
 * often copy these names, e.g. a "SOL" or "USDe" worth a fraction of a cent.
 */
export const REAL_MINTS: Record<string, string> = {
  SOL: "So11111111111111111111111111111111111111112",
  WSOL: "So11111111111111111111111111111111111111112",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  USDE: "DEkqHyPN7GMRJ5cArtQFAWefqbZb33Hyf6s5iCwjEonT",
  PYUSD: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  JTO: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL",
  RAY: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
  PYTH: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
  POPCAT: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  JITOSOL: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
  MSOL: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
  BSOL: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1",
};

/** "fake SOL" when a token borrows a famous name but isn't the real coin. */
export function displaySymbol(symbol: string, address: string): string {
  const real = REAL_MINTS[symbol.replace(/^\$/, "").trim().toUpperCase()];
  return real && real !== address ? `fake ${symbol}` : symbol;
}

export const isDuplicate = (dupes: Set<string>, symbol: string) => dupes.has(symbol.trim().toLowerCase());
