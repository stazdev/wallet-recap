/**
 * Should-have: dust sweep via Jupiter Swap API before closing.
 * Flow: GET /quote → POST /swap → user signs → confirm → closeAccount.
 * One swap per transaction. Cut this first if behind schedule.
 */
export const JUPITER_API = "https://lite-api.jup.ag/swap/v1";

export async function getSweepQuote(inputMint: string, amountRaw: string, outputMint: string): Promise<never> {
  throw new Error(`Dust sweep not implemented yet (${inputMint} → ${outputMint}, ${amountRaw}).`);
}
