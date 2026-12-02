import type { Period } from "./types";

const DAY = 24 * 60 * 60 * 1000;

/** [from, to] for a period. Week = last 7 days, month = last 30, year = this calendar year so far. */
export function periodWindow(period: Period, now = new Date()): { from: Date; to: Date } {
  const to = now;
  if (period === "week") return { from: new Date(to.getTime() - 7 * DAY), to };
  if (period === "month") return { from: new Date(to.getTime() - 30 * DAY), to };
  return { from: new Date(Date.UTC(to.getUTCFullYear(), 0, 1)), to };
}

/** The previous window of the same length ("this month vs last month"). */
export function previousWindow(from: Date, to: Date) {
  const len = to.getTime() - from.getTime();
  return { from: new Date(from.getTime() - len), to: from };
}

/** Split a range into windows of at most 30 days (trades endpoint limit). A year is about 13 windows. */
export function splitWindows(from: Date, to: Date, maxDays = 30): { from: Date; to: Date }[] {
  const out: { from: Date; to: Date }[] = [];
  let start = from.getTime();
  while (start < to.getTime()) {
    const end = Math.min(start + maxDays * DAY, to.getTime());
    out.push({ from: new Date(start), to: new Date(end) });
    start = end;
  }
  return out;
}

export function isPeriod(v: unknown): v is Period {
  return v === "week" || v === "month" || v === "year";
}
