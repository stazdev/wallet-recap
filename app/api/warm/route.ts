import { refreshRecap } from "@/lib/recap";
import type { Period } from "@/lib/types";

/** Building three recaps for a busy wallet can take a while. */
export const maxDuration = 300;

/**
 * GET /api/warm: rebuilds the demo wallet's week, month and Wrapped recaps so judges
 * never wait on a cold cache. Called daily by Vercel Cron (vercel.json), which sends
 * "Authorization: Bearer $CRON_SECRET"; anyone else is turned away.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Not allowed." }, { status: 401 });
  }
  const demo = process.env.NEXT_PUBLIC_DEMO_WALLET;
  if (!demo) return Response.json({ error: "No demo wallet set." }, { status: 400 });

  const periods: Period[] = ["week", "month", "year"];
  const results: Record<string, string> = {};
  for (const period of periods) {
    const started = Date.now();
    try {
      const recap = await refreshRecap(demo, period);
      results[period] = `${recap.cards.length} cards in ${((Date.now() - started) / 1000).toFixed(1)}s`;
    } catch (e) {
      console.error(`warm ${period} failed`, e);
      results[period] = "failed";
    }
  }
  return Response.json({ warmed: results });
}
