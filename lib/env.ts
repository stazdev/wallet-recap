import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}. Copy .env.example to .env.local and fill it in.`);
  return value;
}

export const env = {
  coingeckoKey: () => required("COINGECKO_API_KEY"),
  solanaRpcUrl: () => process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
  upstashUrl: process.env.UPSTASH_REDIS_REST_URL,
  upstashToken: process.env.UPSTASH_REDIS_REST_TOKEN,
};
