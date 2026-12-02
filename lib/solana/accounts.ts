import { Connection, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import type { TokenAccountInfo } from "../types";

interface ParsedTokenInfo {
  mint: string;
  state: "initialized" | "frozen" | string;
  tokenAmount: { amount: string; decimals: number; uiAmount: number | null };
  extensions?: { extension: string; state?: { withheldAmount?: number | string } }[];
}

/** Every SPL Token and Token-2022 account owned by `owner`, parsed. */
export async function getTokenAccounts(connection: Connection, owner: string): Promise<TokenAccountInfo[]> {
  const ownerKey = new PublicKey(owner);
  const programs = [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID];
  const results = await Promise.all(
    programs.map((programId) => connection.getParsedTokenAccountsByOwner(ownerKey, { programId }, "confirmed")),
  );

  return results.flatMap((res, i) =>
    res.value.map(({ pubkey, account }) => {
      const info = (account.data as { parsed: { info: ParsedTokenInfo } }).parsed.info;
      const withheld = info.extensions?.find((e) => e.extension === "transferFeeAmount")?.state?.withheldAmount;
      return {
        account: pubkey.toBase58(),
        mint: info.mint,
        programId: programs[i].toBase58(),
        amountRaw: info.tokenAmount.amount,
        decimals: info.tokenAmount.decimals,
        uiAmount: info.tokenAmount.uiAmount ?? 0,
        lamports: account.lamports,
        frozen: info.state === "frozen",
        hasWithheldFees: withheld !== undefined && Number(withheld) > 0,
      };
    }),
  );
}
