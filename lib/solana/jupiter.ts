import { Connection, VersionedTransaction } from "@solana/web3.js";

/**
 * Dust sweep: sell a small coin for SOL through Jupiter's free Swap API, so its empty
 * account can be closed afterwards. One swap per transaction; the user signs.
 * Jupiter allows these calls from the browser (CORS), so no server proxy is needed.
 */
export const JUPITER_API = "https://lite-api.jup.ag/swap/v1";
export const SOL_MINT = "So11111111111111111111111111111111111111112";
/** 3%: dust is often thinly traded; the quote shows what you actually get. */
const SLIPPAGE_BPS = 300;

export interface SweepQuote {
  inputMint: string;
  inAmount: string;
  /** Lamports of SOL expected out */
  outAmount: string;
  priceImpactPct: string;
  /** Jupiter's full quote, sent back unchanged to build the swap */
  raw: Record<string, unknown>;
}

/** Quote for selling `amountRaw` of a coin for SOL. Null when Jupiter has no route (nobody buying). */
export async function getSweepQuote(inputMint: string, amountRaw: string): Promise<SweepQuote | null> {
  const url = `${JUPITER_API}/quote?inputMint=${inputMint}&outputMint=${SOL_MINT}&amount=${amountRaw}&slippageBps=${SLIPPAGE_BPS}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const q = (await res.json()) as Record<string, unknown>;
  if (q.error || !q.outAmount || q.outAmount === "0") return null;
  return { inputMint, inAmount: String(q.inAmount), outAmount: String(q.outAmount), priceImpactPct: String(q.priceImpactPct ?? "0"), raw: q };
}

/** The swap transaction for a quote, ready for the wallet to sign. */
export async function buildSweepTransaction(quote: SweepQuote, owner: string): Promise<VersionedTransaction> {
  const res = await fetch(`${JUPITER_API}/swap`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      quoteResponse: quote.raw,
      userPublicKey: owner,
      wrapAndUnwrapSol: true, // pay out plain SOL, not wrapped SOL
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: "auto",
    }),
  });
  if (!res.ok) throw new Error(`Jupiter swap build failed (${res.status})`);
  const { swapTransaction } = (await res.json()) as { swapTransaction?: string };
  if (!swapTransaction) throw new Error("Jupiter returned no transaction");
  const bytes = Uint8Array.from(atob(swapTransaction), (c) => c.charCodeAt(0));
  return VersionedTransaction.deserialize(bytes);
}

/** Test a sale before asking for a signature. */
export async function simulateSweep(connection: Connection, tx: VersionedTransaction) {
  const sim = await connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
  return { ok: !sim.value.err, logs: sim.value.logs ?? [] };
}
