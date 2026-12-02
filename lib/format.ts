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
