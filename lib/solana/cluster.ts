/** Which Solana network an RPC endpoint points at, for explorer links and labels. */
export function clusterOf(endpoint: string): "devnet" | "testnet" | "mainnet" {
  if (/devnet/i.test(endpoint)) return "devnet";
  if (/testnet/i.test(endpoint)) return "testnet";
  return "mainnet";
}

export function solscanTx(signature: string, endpoint: string) {
  const c = clusterOf(endpoint);
  return `https://solscan.io/tx/${signature}${c === "mainnet" ? "" : `?cluster=${c}`}`;
}
