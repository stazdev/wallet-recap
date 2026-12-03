import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { createBurnCheckedInstruction, createCloseAccountInstruction } from "@solana/spl-token";
import type { ClassifiedAccount } from "../types";
import { getTokenAccounts } from "./accounts";

/** Starting batch size; test the real limit (transaction size is the constraint). */
export const ACCOUNTS_PER_TX = 10;

export type CleanupAction = { kind: "close"; account: ClassifiedAccount } | { kind: "burn_close"; account: ClassifiedAccount };

/** Instructions for one account. Never closes a non-empty account without burning it in the same tx. */
function instructionsFor(action: CleanupAction, owner: PublicKey): TransactionInstruction[] {
  const a = action.account;
  const account = new PublicKey(a.account);
  const mint = new PublicKey(a.mint);
  const programId = new PublicKey(a.programId);
  const ixs: TransactionInstruction[] = [];
  if (action.kind === "burn_close" && a.amountRaw !== "0") {
    ixs.push(createBurnCheckedInstruction(account, mint, owner, BigInt(a.amountRaw), a.decimals, [], programId));
  }
  ixs.push(createCloseAccountInstruction(account, owner, owner, [], programId));
  return ixs;
}

/**
 * Safety rule 3: re-fetch balances right before building. Any account whose
 * on-chain state no longer matches what the user previewed is dropped.
 */
export async function refreshActions(
  connection: Connection,
  owner: string,
  actions: CleanupAction[],
  /** Accounts sold seconds ago: the RPC can lag, so wait (up to ~10s) for them to read empty. */
  justSold: Set<string> = new Set(),
) {
  let fresh = new Map((await getTokenAccounts(connection, owner)).map((a) => [a.account, a]));
  for (let tries = 0; tries < 6; tries++) {
    const lagging = [...justSold].some((acc) => {
      const now = fresh.get(acc);
      return now && now.amountRaw !== "0";
    });
    if (!lagging) break;
    await new Promise((r) => setTimeout(r, 1500));
    fresh = new Map((await getTokenAccounts(connection, owner)).map((a) => [a.account, a]));
  }
  const kept: CleanupAction[] = [];
  const dropped: { action: CleanupAction; reason: string }[] = [];
  for (const act of actions) {
    const now = fresh.get(act.account.account);
    if (!now) dropped.push({ action: act, reason: "Account no longer exists." });
    else if (now.frozen) dropped.push({ action: act, reason: "Account is frozen." });
    else if (act.kind === "close" && now.amountRaw !== "0") dropped.push({ action: act, reason: "It has a balance again." });
    else if (act.kind === "burn_close" && now.amountRaw !== act.account.amountRaw)
      dropped.push({ action: act, reason: "Balance changed since the preview." });
    else kept.push(act);
  }
  return { kept, dropped };
}

export async function buildCleanupTransactions(connection: Connection, owner: PublicKey, actions: CleanupAction[]) {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const txs: VersionedTransaction[] = [];
  for (let i = 0; i < actions.length; i += ACCOUNTS_PER_TX) {
    const batch = actions.slice(i, i + ACCOUNTS_PER_TX);
    const ixs = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 20_000 * batch.length + 10_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000 }),
      ...batch.flatMap((a) => instructionsFor(a, owner)),
    ];
    const msg = new TransactionMessage({ payerKey: owner, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message();
    txs.push(new VersionedTransaction(msg));
  }
  return txs;
}

/** Simulate before asking for a signature. Returns plain-English errors per tx. */
export async function simulateAll(connection: Connection, txs: VersionedTransaction[]) {
  return Promise.all(
    txs.map(async (tx) => {
      const sim = await connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
      return sim.value.err ? { ok: false as const, error: plainError(sim.value.err, sim.value.logs) } : { ok: true as const };
    }),
  );
}

function plainError(err: unknown, logs: string[] | null): string {
  const text = JSON.stringify(err) + (logs ?? []).join(" ");
  if (/insufficient/i.test(text)) return "Not enough SOL to pay the network fee.";
  if (/frozen/i.test(text)) return "One of these accounts is frozen.";
  if (/non-native account can only be closed if its balance is zero/i.test(text)) return "An account still has tokens in it.";
  return "The network rejected this step in a test run, so we skipped it.";
}

/** Send signed txs one by one, confirm each, keep going past failures. */
/** Network errors in plain words. Nothing here means money moved: these never landed. */
export function plainSendError(raw: string): string {
  if (/blockhash not found|block height exceeded|expired/i.test(raw))
    return "The network didn't pick it up in time, so it expired and nothing was sent. Try again; if your wallet waits long for approval, approve within a minute.";
  if (/insufficient (funds|lamports)|0x1\b/i.test(raw)) return "Not enough SOL to pay the network fee.";
  if (/slippage|0x1771|exceeds desired/i.test(raw)) return "The price moved while you were approving. Try again.";
  return "The network didn't accept it. Nothing was sent, so try again.";
}

export async function sendSequential(
  connection: Connection,
  signed: VersionedTransaction[],
  onProgress?: (done: number, total: number) => void,
) {
  const results: { signature?: string; error?: string }[] = [];
  for (const [i, tx] of signed.entries()) {
    try {
      results.push(await sendUntilLanded(connection, tx));
    } catch (e) {
      results.push({ error: plainSendError(e instanceof Error ? e.message : String(e)) });
    }
    onProgress?.(i + 1, signed.length);
  }
  return results;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Busy networks drop transactions. Every transaction was simulated before signing, so send it
 * without preflight and re-send it every 2 seconds until it lands or its own blockhash expires.
 */
async function sendUntilLanded(connection: Connection, tx: VersionedTransaction): Promise<{ signature?: string; error?: string }> {
  const raw = tx.serialize();
  const signature = await connection.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 });
  for (let round = 1; ; round++) {
    await sleep(2000);
    // A rate-limited or failed status check just waits for the next round.
    const status = await connection
      .getSignatureStatuses([signature])
      .then((r) => r.value[0])
      .catch(() => undefined);
    if (status?.err) return { signature, error: plainSendError(JSON.stringify(status.err)) };
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return { signature };
    const valid =
      round % 3 !== 0 ||
      (await connection
        .isBlockhashValid(tx.message.recentBlockhash, { commitment: "confirmed" })
        .then((r) => r.value)
        .catch(() => true));
    if (!valid) {
      await sleep(2000); // one last look: it may have landed in the final blocks
      const last = (await connection.getSignatureStatuses([signature], { searchTransactionHistory: true })).value[0];
      if (last && !last.err) return { signature };
      return { error: plainSendError(last?.err ? JSON.stringify(last.err) : "expired") };
    }
    connection.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
  }
}
