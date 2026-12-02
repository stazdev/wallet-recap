import type { NextRequest } from "next/server";
import { isSolanaAddress } from "@/lib/address";
import { buildHealth } from "@/lib/health";

/** Wallets with hundreds of token accounts need several price batches. */
export const maxDuration = 60;

/** GET /api/health?address=… → Keep / Sweep / Dead / Empty buckets */
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") ?? "";
  if (!isSolanaAddress(address)) return Response.json({ error: "That doesn't look like a Solana address." }, { status: 400 });

  try {
    return Response.json(await buildHealth(address));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "We couldn't check this wallet right now. Try again in a minute." }, { status: 502 });
  }
}
