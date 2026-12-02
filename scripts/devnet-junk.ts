/**
 * Give any devnet wallet some junk to clean up, so the cleanup flow can be tried
 * in the app with a real wallet (e.g. Phantom switched to devnet).
 *
 *   npm run devnet:junk -- <your devnet wallet address>
 *
 * The throwaway test wallet in .devnet/ (see devnet-cleanup-test.ts) pays for it.
 * Creates in YOUR wallet: an empty SPL account, an empty Token-2022 account and two
 * unpriced ("dead") tokens, plus 0.01 devnet SOL for network fees if the wallet is
 * nearly empty. Cleaning them up returns their rent to you.
 */
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, sendAndConfirmTransaction, SystemProgram, Transaction } from "@solana/web3.js";
import { createMint, getOrCreateAssociatedTokenAccount, mintTo, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { existsSync, readFileSync } from "node:fs";

const RPC = process.env.DEVNET_RPC_URL || "https://api.devnet.solana.com";
const WALLET_FILE = ".devnet/test-wallet.json";

async function main() {
  const target = process.argv[2];
  let owner: PublicKey;
  try {
    owner = new PublicKey(target);
  } catch {
    console.log("Usage: npm run devnet:junk -- <your devnet wallet address>");
    process.exit(1);
  }
  if (!existsSync(WALLET_FILE)) {
    console.log("No test wallet yet. Run npm run test:cleanup first (it creates and funds one).");
    process.exit(1);
  }
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(WALLET_FILE, "utf8"))));
  const connection = new Connection(RPC, "confirmed");
  const balance = await connection.getBalance(payer.publicKey);
  if (balance < 0.02 * LAMPORTS_PER_SOL) {
    console.log(`Test wallet ${payer.publicKey.toBase58()} is low on devnet SOL; top it up at https://faucet.solana.com`);
    process.exit(1);
  }

  const mk = (programId: PublicKey) => createMint(connection, payer, payer.publicKey, null, 6, undefined, undefined, programId);
  const ata = (mint: PublicKey, programId = TOKEN_PROGRAM_ID) =>
    getOrCreateAssociatedTokenAccount(connection, payer, mint, owner, false, "confirmed", undefined, programId);

  console.log(`Adding junk to ${owner.toBase58()} on devnet…`);
  if ((await connection.getBalance(owner)) < 0.005 * LAMPORTS_PER_SOL) {
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: owner, lamports: 0.01 * LAMPORTS_PER_SOL }));
    await sendAndConfirmTransaction(connection, tx, [payer]);
    console.log("  ✓ 0.01 devnet SOL for network fees");
  }
  await ata(await mk(TOKEN_PROGRAM_ID));
  console.log("  ✓ empty SPL token account");
  await ata(await mk(TOKEN_2022_PROGRAM_ID), TOKEN_2022_PROGRAM_ID);
  console.log("  ✓ empty Token-2022 account");
  for (const amount of [1_000, 250]) {
    const mint = await mk(TOKEN_PROGRAM_ID);
    const acc = await ata(mint);
    await mintTo(connection, payer, mint, acc.address, payer, amount * 1_000_000);
    console.log(`  ✓ dead token with ${amount.toLocaleString("en-US")} (no price anywhere)`);
  }
  console.log("\nOpen the app's Wallet health screen for this address with your wallet connected on devnet.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
