/** Trader type labels (plan section 4, extended with real data). First match wins, fallback "The Explorer". */
export interface TraderStats {
  tokensTouched: number;
  sells: number;
  buys: number;
  trades: number;
  /** Typical time between buying a coin and selling it */
  medianHoldHours: number | null;
  hasBiggestMiss: boolean;
  /** Share (0–1) of current value in tokens held 6+ months */
  longHoldValueShare: number;
  /** What the wallet holds now, in USD */
  holdingsValueUsd: number;
  /** Share (0–1) of buys within hours of token launch; null if pool age unknown */
  earlyBuyShare: number | null;
  /** Share (0–1) of volume in SOL / stablecoins / blue chips */
  blueChipShare: number;
}

const DAY = 24;

export const TRADER_TYPES = [
  {
    label: "The Collector",
    blurb: "You touched a lot of coins and rarely let go.",
    test: (s: TraderStats) => s.tokensTouched >= 50 && s.sells < s.buys * 0.25,
  },
  {
    label: "Paper Hands",
    blurb: "Quick to sell, and one of them got away.",
    test: (s: TraderStats) => s.medianHoldHours !== null && s.medianHoldHours < DAY && s.hasBiggestMiss,
  },
  {
    label: "Diamond Hands",
    blurb: "Most of your money is in coins you've held for 6+ months.",
    test: (s: TraderStats) => s.longHoldValueShare > 0.5 && s.holdingsValueUsd >= 100,
  },
  {
    label: "The Sniper",
    blurb: "You get in early, often within hours of launch.",
    test: (s: TraderStats) => s.earlyBuyShare !== null && s.earlyBuyShare > 0.3,
  },
  {
    label: "The Steady One",
    blurb: "Few trades, mostly SOL, stablecoins and blue chips.",
    test: (s: TraderStats) => s.trades < 30 && s.blueChipShare > 0.7,
  },
  {
    label: "The Degen",
    blurb: "Lots of small, new coins. High risk, high fun.",
    test: (s: TraderStats) => s.tokensTouched >= 50 && s.blueChipShare < 0.1,
  },
  {
    label: "The Day Trader",
    blurb: "In and out fast. Your typical hold is under a day.",
    test: (s: TraderStats) => s.medianHoldHours !== null && s.medianHoldHours < DAY && s.trades >= 50,
  },
  {
    label: "The Swing Trader",
    blurb: "You hold for days or weeks, then move on.",
    test: (s: TraderStats) => s.medianHoldHours !== null && s.medianHoldHours >= DAY && s.medianHoldHours <= 60 * DAY && s.trades >= 30,
  },
] as const;

export function traderType(s: TraderStats): { label: string; blurb: string } {
  const hit = TRADER_TYPES.find((t) => t.test(s));
  return hit ? { label: hit.label, blurb: hit.blurb } : { label: "The Explorer", blurb: "A bit of everything. You're still finding your style." };
}
