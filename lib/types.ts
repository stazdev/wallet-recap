export type Period = "week" | "month" | "year";

export interface RecapCard {
  id: string;
  /** Short headline, plain English: "Your week in one number" */
  title: string;
  /** The big number or phrase, already formatted: "+$120" */
  value?: string;
  /** Context line, required for every number: "that's +34%" */
  context?: string;
  /** Optional token involved */
  token?: { address: string; symbol: string; logo?: string };
  /** Optional action button, e.g. "Clean it up" → wallet health */
  cta?: { label: string; href: string };
}

export interface Recap {
  address: string;
  period: Period;
  from: string; // ISO
  to: string; // ISO
  currency: "usd";
  cards: RecapCard[];
  totals: {
    netUsd: number;
    trades: number;
    tokensTouched: number;
    volumeUsd: number;
  };
  traderType?: string;
  /** Coins traded in the period, most volume first (for the "Coins you traded" card) */
  coins: CoinActivity[];
  /** True when the wallet trades so much that some trades weren't fetched; numbers are partial */
  truncated: boolean;
  generatedAt: string;
}

export interface CoinActivity {
  address: string;
  symbol: string;
  buys: number;
  sells: number;
  buyUsd: number;
  sellUsd: number;
  volumeUsd: number;
  /** Token logo from CoinGecko, when it has one */
  logo?: string;
}

export type Bucket = "keep" | "sweep" | "dead" | "empty" | "cant_touch";

export interface TokenAccountInfo {
  account: string; // token account pubkey
  mint: string;
  programId: string; // SPL Token or Token-2022
  amountRaw: string; // bigint as string
  decimals: number;
  uiAmount: number;
  lamports: number; // rent held by the account
  frozen: boolean;
  hasWithheldFees: boolean;
}

export interface ClassifiedAccount extends TokenAccountInfo {
  bucket: Bucket;
  symbol?: string;
  valueUsd: number;
  liquidityUsd: number;
  /** Plain-English reason shown to the user */
  reason: string;
}

export interface WalletHealth {
  address: string;
  accounts: ClassifiedAccount[];
  counts: Record<Bucket, number>;
  valueUsd: Record<Bucket, number>;
  /** SOL that cleanup can recover now (empty and dead accounts) */
  recoverableLamports: number;
  /** SOL held by small-but-sellable coins: recoverable after selling them */
  sweepLamports: number;
}
