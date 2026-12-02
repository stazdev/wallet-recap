import "server-only";
import type { Recap } from "../types";
import { buildShortRecap } from "./weekly";

/**
 * Monthly recap (5–7 cards) = weekly cards plus. Day 2 work:
 * - Activity vs last month (use previousWindow from periods.ts)
 * - Trend: "Your SOL holdings grew 12%"
 * - Most traded token
 */
export async function buildMonthly(address: string): Promise<Recap> {
  return buildShortRecap(address, "month");
}
