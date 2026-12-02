/** Trader type labels (plan section 4). First match wins, fallback "The Explorer". */
export interface TraderStats {
  tokensTouched: number;
  sells: number;
  buys: number;
  trades: number;
  medianHoldHours: number | null;
  hasBiggestMiss: boolean;
  /** Share (0–1) of current value in tokens held 6+ months */
  longHoldValueShare: number;
  /** Share (0–1) of buys within hours of token launch; null if pool age unknown */
  earlyBuyShare: number | null;
  /** Share (0–1) of volume in SOL / stablecoins / blue chips */
  blueChipShare: number;
}

export const TRADER_TYPES = [
  {
    label: "The Collector",
    blurb: "You touched a lot of tokens and rarely let go.",
    test: (s: TraderStats) => s.tokensTouched >= 50 && s.sells < s.buys * 0.25,
  },
  {
    label: "Paper Hands",
    blurb: "Quick to sell, and one of them got away.",
    test: (s: TraderStats) => s.medianHoldHours !== null && s.medianHoldHours < 24 && s.hasBiggestMiss,
  },
  {
    label: "Diamond Hands",
    blurb: "Most of your value is in tokens you've held for 6+ months.",
    test: (s: TraderStats) => s.longHoldValueShare > 0.5,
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
] as const;

export function traderType(s: TraderStats): { label: string; blurb: string } {
  const hit = TRADER_TYPES.find((t) => t.test(s));
  return hit ? { label: hit.label, blurb: hit.blurb } : { label: "The Explorer", blurb: "A bit of everything. You're still finding your style." };
}
