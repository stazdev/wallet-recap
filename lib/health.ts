import "server-only";
import { Connection } from "@solana/web3.js";
import { classifyAccount, summarize, type MarketData } from "./classify";
import { getTokensMulti, num } from "./coingecko";
import { env } from "./env";
import { getTokenAccounts } from "./solana/accounts";
import type { WalletHealth } from "./types";

export async function buildHealth(address: string): Promise<WalletHealth> {
  const connection = new Connection(env.solanaRpcUrl(), "confirmed");
  const accounts = await getTokenAccounts(connection, address);
  const mints = [...new Set(accounts.filter((a) => a.amountRaw !== "0").map((a) => a.mint))];

  const market = new Map<string, MarketData>();
  if (mints.length) {
    const tokens = await getTokensMulti(mints);
    for (const t of tokens) {
      const a = t.attributes as Record<string, unknown>;
      const vol = a.volume_usd as Record<string, unknown> | undefined;
      const mint = String(a.address ?? t.id.replace(/^solana_/, ""));
      market.set(mint, {
        priceUsd: a.price_usd == null ? null : num(a.price_usd),
        liquidityUsd: num(a.total_reserve_in_usd),
        symbol: typeof a.symbol === "string" ? a.symbol : undefined,
        // Proxy until fixtures show something better: traded in last 24h → "now", otherwise unknown.
        lastTradeAt: num(vol?.h24) > 0 ? new Date() : undefined,
        // TODO: largeCap from market_cap_usd once a threshold is picked
      });
    }
  }

  return summarize(address, accounts.map((a) => classifyAccount(a, market.get(a.mint))));
}
