import type { NextRequest } from "next/server";
import { isSolanaAddress } from "@/lib/address";
import { CoinGeckoError } from "@/lib/coingecko";
import { isPeriod } from "@/lib/periods";
import { buildMonthly } from "@/lib/recap/monthly";
import { buildWeekly } from "@/lib/recap/weekly";
import { buildYearly } from "@/lib/recap/yearly";

/** Busy wallets can take 30–40s on a cold cache (many trade pages); give them room. */
export const maxDuration = 120;

/** GET /api/recap?address=…&period=week|month|year */
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") ?? "";
  const period = req.nextUrl.searchParams.get("period") ?? "week";

  if (!isSolanaAddress(address)) return Response.json({ error: "That doesn't look like a Solana address." }, { status: 400 });
  if (!isPeriod(period)) return Response.json({ error: "Period must be week, month or year." }, { status: 400 });

  try {
    const recap =
      period === "week" ? await buildWeekly(address) : period === "month" ? await buildMonthly(address) : await buildYearly(address);
    return Response.json(recap);
  } catch (e) {
    console.error(e);
    const status = e instanceof CoinGeckoError && e.status === 429 ? 503 : 502;
    return Response.json({ error: "We couldn't read this wallet right now. Try again in a minute." }, { status });
  }
}
