import type { Bucket, ClassifiedAccount, TokenAccountInfo, WalletHealth } from "./types";

/** Starting thresholds from the plan (section 6). Tune with real data. */
export const THRESHOLDS = {
  keepUsd: 1,
  sweepMinLiquidity: 5_000,
  sweepRecentDays: 7,
  deadMaxLiquidity: 1_000,
  deadInactiveDays: 30,
};

export const WSOL_MINT = "So11111111111111111111111111111111111111112";

/** Never burn, never pre-select. TODO: add tokenized stocks and a large-cap check. */
export const PROTECTED_MINTS = new Set<string>([
  WSOL_MINT,
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", // mSOL
  "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", // bSOL
]);

export interface MarketData {
  priceUsd: number | null;
  liquidityUsd: number;
  /** null = never traded, undefined = unknown */
  lastTradeAt?: Date | null;
  symbol?: string;
  largeCap?: boolean;
}

const daysSince = (d: Date | null) => (d ? (Date.now() - d.getTime()) / 86_400_000 : Infinity);

export function classifyAccount(acc: TokenAccountInfo, m: MarketData | undefined): ClassifiedAccount {
  const valueUsd = m?.priceUsd ? acc.uiAmount * m.priceUsd : 0;
  const liquidityUsd = m?.liquidityUsd ?? 0;
  const out = (bucket: Bucket, reason: string): ClassifiedAccount => ({
    ...acc,
    symbol: m?.symbol,
    valueUsd,
    liquidityUsd,
    bucket,
    reason,
  });

  if (acc.frozen) return out("cant_touch", "The issuer froze this account, so we're leaving it alone.");
  if (acc.hasWithheldFees) return out("cant_touch", "This token holds withheld transfer fees, so it can't be closed safely.");
  if (acc.amountRaw === "0") return out("empty", "Nothing left in here. Closing it gives you back the rent.");
  if (PROTECTED_MINTS.has(acc.mint) || m?.largeCap) return out("keep", "This is a well-known token, so we never touch it.");
  if (valueUsd >= THRESHOLDS.keepUsd) return out("keep", `Worth about $${valueUsd.toFixed(2)}, so it stays.`);

  // undefined = we don't know when it last traded, so skip the inactivity rules
  const idle = m?.lastTradeAt === undefined ? null : daysSince(m.lastTradeAt);
  if (!m?.priceUsd) return out("dead", "No one is pricing this token anymore.");
  if (liquidityUsd < THRESHOLDS.deadMaxLiquidity)
    return out("dead", `Less than $${Math.round(liquidityUsd)} of liquidity, so you can't really sell it.`);
  if (idle !== null && idle >= THRESHOLDS.deadInactiveDays)
    return out("dead", Number.isFinite(idle) ? `No one has traded this in ${Math.floor(idle)} days.` : "No recent trades at all.");
  if (liquidityUsd >= THRESHOLDS.sweepMinLiquidity && idle !== null && idle <= THRESHOLDS.sweepRecentDays)
    return out("sweep", "Worth less than $1, but still tradable. You can swap it before closing.");
  return out("dead", "Worth less than $1 and hard to sell.");
}

export function summarize(address: string, accounts: ClassifiedAccount[]): WalletHealth {
  const buckets: Bucket[] = ["keep", "sweep", "dead", "empty", "cant_touch"];
  const counts = Object.fromEntries(buckets.map((b) => [b, 0])) as Record<Bucket, number>;
  const valueUsd = Object.fromEntries(buckets.map((b) => [b, 0])) as Record<Bucket, number>;
  let recoverableLamports = 0;
  let sweepLamports = 0;
  for (const a of accounts) {
    counts[a.bucket]++;
    valueUsd[a.bucket] += a.valueUsd;
    // Only what cleanup can close right now. Sweep coins still have value: they need
    // selling first, so their rent is reported separately.
    if (a.bucket === "empty" || a.bucket === "dead") recoverableLamports += a.lamports;
    if (a.bucket === "sweep") sweepLamports += a.lamports;
  }
  return { address, accounts, counts, valueUsd, recoverableLamports, sweepLamports };
}
