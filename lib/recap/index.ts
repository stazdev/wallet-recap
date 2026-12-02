import "server-only";
import { cache } from "../cache";
import type { Period, Recap } from "../types";
import { buildMonthly } from "./monthly";
import { buildWeekly } from "./weekly";
import { buildYearly } from "./yearly";

/** Finished recaps are cached whole: 10 minutes for everyone, about a day for the demo wallet. */
const RECAP_TTL = 60 * 10;
const DEMO_TTL = 60 * 60 * 26; // a daily cron refreshes it, with two hours of overlap

export const isDemoWallet = (address: string) => !!process.env.NEXT_PUBLIC_DEMO_WALLET && address === process.env.NEXT_PUBLIC_DEMO_WALLET;

const key = (period: Period, address: string) => `recap:v1:${period}:${address}`;

export function buildRecap(address: string, period: Period): Promise<Recap> {
  return period === "week" ? buildWeekly(address) : period === "month" ? buildMonthly(address) : buildYearly(address);
}

/** Cached recap. Judges trying the demo wallet always get an instant answer. */
export async function getRecap(address: string, period: Period): Promise<Recap> {
  const hit = await cache.get<Recap>(key(period, address));
  if (hit) return hit;
  return refreshRecap(address, period);
}

/** Build and store, ignoring any cached copy (used by the daily warm-up). */
export async function refreshRecap(address: string, period: Period): Promise<Recap> {
  const recap = await buildRecap(address, period);
  await cache.set(key(period, address), recap, isDemoWallet(address) ? DEMO_TTL : RECAP_TTL);
  return recap;
}
