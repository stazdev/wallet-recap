/** Copy rules: always show currency and sign; estimates get "~". */
export function usd(n: number, { sign = false, estimate = false } = {}) {
  const abs = Math.abs(n);
  const s = abs >= 1000 ? abs.toLocaleString("en-US", { maximumFractionDigits: 0 }) : abs.toFixed(2);
  const prefix = n < 0 ? "-" : sign && n > 0 ? "+" : "";
  return `${estimate ? "~" : ""}${prefix}$${s}`;
}

export function pct(n: number) {
  const prefix = n < 0 ? "-" : n > 0 ? "+" : "";
  return `${prefix}${Math.abs(n).toFixed(Math.abs(n) < 10 ? 1 : 0)}%`;
}

export function sol(lamports: number) {
  return `${(lamports / 1e9).toFixed(lamports < 1e8 ? 4 : 2)} SOL`;
}

/** Token price in plain decimals, even for tiny memecoin prices ($0.000000260, never 2.6e-7). */
export function price(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
  const decimals = Math.min(12, Math.max(4, -Math.floor(Math.log10(n)) + 2));
  return `$${n.toFixed(decimals)}`;
}

/** "3.2×" style multiple. */
export const times = (n: number) => `${n >= 10 ? Math.round(n) : n.toFixed(1)}×`;
