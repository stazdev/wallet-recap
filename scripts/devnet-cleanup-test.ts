/**
 * End-to-end test of the cleanup code on Solana devnet (free test network, no real money).
 *
 *   npm run test:cleanup
 *
 * 1. Creates (or reuses) a throwaway wallet in .devnet/test-wallet.json and funds it
 *    from the devnet faucet.
 * 2. Sets up junk like a real wallet has: two empty token accounts (classic SPL and
 *    Token-2022), a "dead" token with a balance, and a token we must never touch.
 * 3. Runs the app's real cleanup code (lib/solana/cleanup.ts):
 *    - safety: closing an account that still has tokens must fail in simulation
 *    - safety: if a balance changes after the preview, that action must be dropped
 *    - happy path: close the empties, burn + close the dead token, sign, send, confirm
 * 4. Checks the result on-chain: cleaned accounts are gone, the kept token is untouched,
 *    and the rent came back.
 */
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { createMint, getOrCreateAssociatedTokenAccount, mintTo, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { classifyAccount } from "../lib/classify";
import { getTokenAccounts } from "../lib/solana/accounts";
import { buildCleanupTransactions, refreshActions, sendSequential, simulateAll, type CleanupAction } from "../lib/solana/cleanup";
import type { ClassifiedAccount, TokenAccountInfo } from "../lib/types";

const RPC = process.env.DEVNET_RPC_URL || "https://api.devnet.solana.com";
const WALLET_FILE = ".devnet/test-wallet.json";
const connection = new Connection(RPC, "confirmed");

const ok = (msg: string) => console.log(`  ✓ ${msg}`);
const step = (msg: string) => console.log(`\n${msg}`);
let failures = 0;
const check = (cond: boolean, msg: string) => {
  if (cond) ok(msg);
  else {
    failures++;
    console.log(`  ✗ ${msg}`);
  }
};
const sol = (l: number) => `${(l / LAMPORTS_PER_SOL).toFixed(6)} SOL`;

function loadWallet(): Keypair {
  if (existsSync(WALLET_FILE)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(WALLET_FILE, "utf8"))));
  mkdirSync(".devnet", { recursive: true });
  const kp = Keypair.generate();
  writeFileSync(WALLET_FILE, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return kp;
}

async function fund(owner: PublicKey) {
  const have = await connection.getBalance(owner);
  if (have >= 0.05 * LAMPORTS_PER_SOL) return have;
  // Some RPCs (e.g. a provider's devnet endpoint via DEVNET_RPC_URL) still hand out
  // test SOL; the public devnet RPC faucet is closed, so this usually falls through.
  try {
    const sig = await connection.requestAirdrop(owner, 1 * LAMPORTS_PER_SOL);
    const bh = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig, ...bh }, "confirmed");
    return connection.getBalance(owner);
  } catch {
    /* fall through to the web faucet */
  }
  console.log(`\nThis test wallet needs free devnet SOL (it has ${sol(have)}).`);
  console.log(`  1. Open https://faucet.solana.com and sign in with GitHub`);
  console.log(`  2. Choose Devnet, paste this address and request 1 SOL:\n     ${owner.toBase58()}`);
  console.log(`  3. Run npm run test:cleanup again.`);
  process.exit(2);
}

const asPreview = (a: TokenAccountInfo): ClassifiedAccount => classifyAccount(a, undefined);

async function main() {
  const payer = loadWallet();
  const owner = payer.publicKey;
  console.log(`Devnet test wallet: ${owner.toBase58()}`);
  console.log(`RPC: ${RPC}`);

  step("1. Funding");
  const start = await fund(owner);
  ok(`balance ${sol(start)}`);

  step("2. Setting up junk accounts");
  const mk = (programId: PublicKey) => createMint(connection, payer, owner, null, 6, undefined, undefined, programId);
  const emptyMint = await mk(TOKEN_PROGRAM_ID);
  const empty2022Mint = await mk(TOKEN_2022_PROGRAM_ID);
  const deadMint = await mk(TOKEN_PROGRAM_ID);
  const keepMint = await mk(TOKEN_PROGRAM_ID);
  const ata = (mint: PublicKey, programId = TOKEN_PROGRAM_ID) =>
    getOrCreateAssociatedTokenAccount(connection, payer, mint, owner, false, "confirmed", undefined, programId);
  const emptyAcc = await ata(emptyMint);
  const empty2022Acc = await ata(empty2022Mint, TOKEN_2022_PROGRAM_ID);
  const deadAcc = await ata(deadMint);
  const keepAcc = await ata(keepMint);
  await mintTo(connection, payer, deadMint, deadAcc.address, owner, 1_000_000_000); // 1,000 dead tokens
  await mintTo(connection, payer, keepMint, keepAcc.address, owner, 5_000_000); // 5 tokens we keep
  ok("empty SPL account, empty Token-2022 account, a dead token with 1,000, a kept token with 5");

  const byAddr = async () => new Map((await getTokenAccounts(connection, owner.toBase58())).map((a) => [a.account, a]));
  let accounts = await byAddr();
  const get = (k: PublicKey) => accounts.get(k.toBase58())!;
  check(!!get(empty2022Acc.address) && get(empty2022Acc.address).programId === TOKEN_2022_PROGRAM_ID.toBase58(), "reads Token-2022 accounts too");
  check(asPreview(get(emptyAcc.address)).bucket === "empty", "empty account is classified Empty");
  check(asPreview(get(deadAcc.address)).bucket === "dead", "unpriced token is classified Dead");

  step("3. Safety: closing an account that still has tokens");
  const unsafe: CleanupAction[] = [{ kind: "close", account: asPreview(get(keepAcc.address)) }];
  const [sim] = await simulateAll(connection, await buildCleanupTransactions(connection, owner, unsafe));
  check(!sim.ok, `simulation blocks it${!sim.ok ? ` ("${sim.error}")` : ""}`);

  step("4. Safety: balance changes after the preview");
  const preview: CleanupAction[] = [
    { kind: "close", account: asPreview(get(emptyAcc.address)) },
    { kind: "close", account: asPreview(get(empty2022Acc.address)) },
    { kind: "burn_close", account: asPreview(get(deadAcc.address)) },
  ];
  await mintTo(connection, payer, deadMint, deadAcc.address, owner, 5_000_000); // someone sends 5 more after the preview
  const stale = await refreshActions(connection, owner.toBase58(), preview);
  check(stale.dropped.length === 1 && stale.dropped[0].action.account.mint === deadMint.toBase58(), `changed account is dropped ("${stale.dropped[0]?.reason}")`);
  check(stale.kept.length === 2, "the other two actions are kept");

  step("5. Cleanup: close empties, burn + close the dead token");
  accounts = await byAddr(); // a fresh preview, as the app would show
  const actions: CleanupAction[] = [
    { kind: "close", account: asPreview(get(emptyAcc.address)) },
    { kind: "close", account: asPreview(get(empty2022Acc.address)) },
    { kind: "burn_close", account: asPreview(get(deadAcc.address)) },
  ];
  const expectedRent = actions.reduce((s, a) => s + a.account.lamports, 0);
  const { kept, dropped } = await refreshActions(connection, owner.toBase58(), actions);
  check(dropped.length === 0, "fresh balances match the preview");
  const txs = await buildCleanupTransactions(connection, owner, kept);
  ok(`${txs.length} transaction(s) built for ${kept.length} accounts`);
  const sims = await simulateAll(connection, txs);
  check(sims.every((s) => s.ok), "every transaction passes simulation");
  const before = await connection.getBalance(owner);
  // The app signs with the connected wallet (signAllTransactions); here the test key signs.
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  for (const tx of txs) {
    tx.message.recentBlockhash = blockhash;
    tx.sign([payer]);
  }
  const results = await sendSequential(connection, txs, (d, t) => ok(`sent ${d} of ${t}`));
  check(results.every((r) => r.signature && !r.error), "all transactions confirmed");
  for (const r of results) if (r.signature) console.log(`    https://solscan.io/tx/${r.signature}?cluster=devnet`);

  step("6. Checking the result on-chain");
  accounts = await byAddr();
  check(!accounts.has(emptyAcc.address.toBase58()), "empty SPL account is closed");
  check(!accounts.has(empty2022Acc.address.toBase58()), "empty Token-2022 account is closed");
  check(!accounts.has(deadAcc.address.toBase58()), "dead token is burned and its account closed");
  check(accounts.get(keepAcc.address.toBase58())?.amountRaw === "5000000", "kept token is untouched (still 5)");
  const after = await connection.getBalance(owner);
  const gained = after - before;
  check(gained > 0 && gained <= expectedRent, `rent came back: +${sol(gained)} (preview said ~${sol(expectedRent)}, minus network fees)`);

  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed.");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
