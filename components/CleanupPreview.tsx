"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { VersionedTransaction } from "@solana/web3.js";
import { Archive, Check, Coins, ExternalLink, Loader2, ShieldAlert, Skull, X } from "lucide-react";
import { useRef, useState } from "react";
import { sol, usd } from "@/lib/format";
import { clusterOf, solscanTx } from "@/lib/solana/cluster";
import { getTokenAccounts } from "@/lib/solana/accounts";
import { buildSweepTransaction, getSweepQuote, simulateSweep } from "@/lib/solana/jupiter";
import {
  ACCOUNTS_PER_TX,
  buildCleanupTransactions,
  refreshActions,
  sendSequential,
  simulateAll,
  type CleanupAction,
} from "@/lib/solana/cleanup";
import type { ClassifiedAccount } from "@/lib/types";
import { CountUp } from "./ui/CountUp";
import { Toggle } from "./ui/Toggle";

type Phase = "checking" | "pricing" | "sellSign" | "selling" | "testing" | "signing" | "sending";
type Skipped = { label: string; reason: string };
type Receipt = {
  recovered: number; // lamports from accounts actually closed
  closed: number;
  burned: number;
  sold: number;
  soldLamports: number; // SOL from sales, as quoted by Jupiter
  txs: { signature?: string; error?: string; kind: "sell" | "clean" }[];
  skipped: Skipped[];
};

const label = (a: ClassifiedAccount) => a.symbol ?? `${a.mint.slice(0, 4)}…${a.mint.slice(-4)}`;

/** Wallet errors in plain words. */
function walletError(e: unknown) {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (/reject|denied|cancel/i.test(msg)) return "You cancelled in your wallet. Nothing was sent.";
  return "Your wallet couldn't sign this. Nothing was sent.";
}

/**
 * Cleanup preview → sign → send → receipt.
 * Safety rules: list every action, never pre-select Keep, burns need explicit consent,
 * re-check balances right before building, simulate every transaction before asking
 * for a signature, send one at a time and keep going past failures.
 */
export function CleanupPreview({ accounts, onDone }: { accounts: ClassifiedAccount[]; onDone?: () => void }) {
  const { connection } = useConnection();
  const { publicKey, signAllTransactions, signTransaction } = useWallet();
  // Sweep coins (under $1, still sellable) are sold for SOL first, then closed.
  const candidates = accounts.filter((a) => a.bucket === "empty" || a.bucket === "dead" || a.bucket === "sweep");
  // Only empty accounts start selected; burning and selling are always opt-in.
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(candidates.filter((a) => a.bucket === "empty").map((a) => a.account)),
  );
  const [understood, setUnderstood] = useState(false);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const chosen = candidates.filter((a) => selected.has(a.account));
  const burns = chosen.filter((a) => a.bucket === "dead").length;
  const sells = chosen.filter((a) => a.bucket === "sweep").length;
  const lamports = chosen.reduce((s, a) => s + a.lamports, 0);
  const busy = phase !== null;
  const devnet = clusterOf(connection.rpcEndpoint) !== "mainnet";

  const toggle = (account: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(account);
      else next.delete(account);
      return next;
    });

  async function run() {
    if (!publicKey || (!signAllTransactions && !signTransaction)) return;
    setError(null);
    setReceipt(null);
    requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    const skipped: Skipped[] = [];
    const owner = publicKey.toBase58();
    const signAll = async (txs: VersionedTransaction[]) => {
      try {
        return signAllTransactions ? await signAllTransactions(txs) : await Promise.all(txs.map((t) => signTransaction!(t)));
      } catch (e) {
        throw new Error(walletError(e));
      }
    };
    const sellReceipts: Receipt["txs"] = [];
    let sold = 0;
    let soldLamports = 0;
    try {
      // A. Sell the chosen small coins for SOL (one swap each), so their accounts end up empty.
      const toSell = chosen.filter((a) => a.bucket === "sweep");
      const nowEmpty: ClassifiedAccount[] = [];
      if (toSell.length) {
        setPhase("pricing");
        const fresh = new Map((await getTokenAccounts(connection, owner)).map((a) => [a.account, a]));
        const sales: { account: ClassifiedAccount; tx: VersionedTransaction; out: number }[] = [];
        for (const a of toSell) {
          const cur = fresh.get(a.account);
          if (!cur) {
            skipped.push({ label: label(a), reason: "Account no longer exists." });
            continue;
          }
          if (cur.amountRaw === "0") {
            nowEmpty.push({ ...a, amountRaw: "0", uiAmount: 0 }); // already sold elsewhere: just close it
            continue;
          }
          const quote = await getSweepQuote(a.mint, cur.amountRaw).catch(() => null);
          if (!quote) {
            skipped.push({ label: label(a), reason: "No one is buying this right now, so we left it." });
            continue;
          }
          try {
            const tx = await buildSweepTransaction(quote, owner);
            const sim = await simulateSweep(connection, tx);
            if (!sim.ok) {
              skipped.push({ label: label(a), reason: "Selling failed in a test run, so we left it." });
              continue;
            }
            sales.push({ account: { ...a, amountRaw: "0", uiAmount: 0 }, tx, out: Number(quote.outAmount) });
          } catch {
            skipped.push({ label: label(a), reason: "Couldn't get a sale ready, so we left it." });
          }
        }

        if (sales.length) {
          setPhase("sellSign");
          const signedSales = await signAll(sales.map((s) => s.tx));
          setPhase("selling");
          setProgress({ done: 0, total: signedSales.length });
          const res = await sendSequential(connection, signedSales, (done, total) => setProgress({ done, total }));
          res.forEach((r, i) => {
            sellReceipts.push({ ...r, kind: "sell" });
            if (r.signature && !r.error) {
              sold++;
              soldLamports += sales[i].out;
              nowEmpty.push(sales[i].account);
            } else skipped.push({ label: label(sales[i].account), reason: r.error ?? "The sale didn't go through." });
          });
          setProgress(null);
        }
      }

      // B. Close: chosen empty/dead accounts, plus the ones just sold. Fresh balances first.
      setPhase("checking");
      const actions: CleanupAction[] = [
        ...chosen.filter((a) => a.bucket !== "sweep").map((a): CleanupAction => ({ kind: a.bucket === "dead" ? "burn_close" : "close", account: a })),
        ...nowEmpty.map((a): CleanupAction => ({ kind: "close", account: a })),
      ];
      const { kept, dropped } = actions.length ? await refreshActions(connection, owner, actions, new Set(nowEmpty.map((a) => a.account))) : { kept: [], dropped: [] };
      for (const d of dropped) skipped.push({ label: label(d.action.account), reason: d.reason });
      if (!kept.length) {
        if (sold) {
          setReceipt({ recovered: 0, closed: 0, burned: 0, sold, soldLamports, txs: sellReceipts, skipped });
          return;
        }
        // Say what actually happened (a sale that didn't go through, no buyers…), not a generic line.
        if (skipped.length) throw new Error(skipped.map((s) => `${s.label}: ${s.reason}`).join(" "));
        throw new Error("Nothing left to clean: every account changed since the preview.");
      }

      // 2. Build and test every transaction before asking for a signature.
      setPhase("testing");
      const txs = await buildCleanupTransactions(connection, publicKey, kept);
      const sims = await simulateAll(connection, txs);
      const batches = txs.map((tx, i) => ({ tx, actions: kept.slice(i * ACCOUNTS_PER_TX, (i + 1) * ACCOUNTS_PER_TX), sim: sims[i] }));
      const good = batches.filter((b) => b.sim.ok);
      for (const b of batches)
        if (!b.sim.ok) for (const a of b.actions) skipped.push({ label: label(a.account), reason: b.sim.error ?? "Failed a test run." });
      if (!good.length) throw new Error("Every step failed its test run, so nothing was sent.");

      // 3. One wallet prompt for everything (falls back to one prompt per transaction).
      setPhase("signing");
      const signed = await signAll(good.map((b) => b.tx));

      // 4. Send one at a time, keep going past failures.
      setPhase("sending");
      setProgress({ done: 0, total: signed.length });
      const results = await sendSequential(connection, signed, (done, total) => setProgress({ done, total }));

      let recovered = 0;
      let closed = 0;
      let burned = 0;
      results.forEach((r, i) => {
        const acts = good[i].actions;
        if (r.signature && !r.error) {
          for (const a of acts) {
            recovered += a.account.lamports;
            closed++;
            if (a.kind === "burn_close") burned++;
          }
        } else for (const a of acts) skipped.push({ label: label(a.account), reason: r.error ?? "Didn't go through." });
      });
      setReceipt({ recovered, closed, burned, sold, soldLamports, txs: [...sellReceipts, ...results.map((r) => ({ ...r, kind: "clean" as const }))], skipped });
    } catch (e) {
      // If coins were already sold, show that rather than a bare error.
      if (sold) setReceipt({ recovered: 0, closed: 0, burned: 0, sold, soldLamports, txs: sellReceipts, skipped: [...skipped, { label: "Closing", reason: e instanceof Error ? e.message : "Didn't finish." }] });
      else setError(e instanceof Error ? e.message : "Something went wrong. Nothing was sent.");
    } finally {
      setPhase(null);
      setProgress(null);
    }
  }

  if (receipt) return <ReceiptCard receipt={receipt} endpoint={connection.rpcEndpoint} onDone={onDone} />;

  if (!candidates.length) {
    return <div className="reveal glass-strong rounded-[var(--r-card)] p-5 text-[15px]">Nothing to clean. Your wallet is already tidy.</div>;
  }

  return (
    <div className="flex flex-col gap-2.5">
      {devnet && <p className="reveal rounded-full bg-white/70 px-4 py-2 text-center text-xs text-ink-soft">Devnet: test network, no real money</p>}

      {candidates.map((a) => {
        const dead = a.bucket === "dead";
        const sweep = a.bucket === "sweep";
        const Icon = dead ? Skull : sweep ? Coins : Archive;
        return (
          <div key={a.account} className="reveal glass tile flex items-center gap-3 p-3 pr-4">
            <span className="icon-chip">
              <Icon className="size-[18px]" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[15px] font-medium">
                {dead ? "Burn and close" : sweep ? "Sell and close" : "Close"} · {label(a)}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-soft">
                {sweep ? `Worth about ${usd(a.valueUsd)}. We sell it for SOL, then close the account.` : a.reason}
              </div>
            </div>
            <Toggle checked={selected.has(a.account)} onChange={(v) => toggle(a.account, v)} label={`Select ${label(a)}`} disabled={busy} />
          </div>
        );
      })}

      {burns > 0 && (
        <div className="reveal tile flex items-center gap-3 border border-danger/20 bg-white/60 p-3 pr-4">
          <span className="icon-chip text-danger">
            <ShieldAlert className="size-[18px]" strokeWidth={1.8} />
          </span>
          <p className="flex-1 text-[13.5px] leading-snug">
            I understand burning {burns} token{burns > 1 ? "s" : ""} can&apos;t be undone.
          </p>
          <Toggle checked={understood} onChange={setUnderstood} label="I understand burning can't be undone" disabled={busy} />
        </div>
      )}

      <div ref={panel}>{(busy || error) && <Progress phase={phase} progress={progress} error={error} withSell={sells > 0} />}</div>

      <button
        onClick={run}
        disabled={busy || chosen.length === 0 || (burns > 0 && !understood)}
        className="reveal btn-dark mt-2 flex h-14 items-center justify-between pl-6 pr-2 text-[15px] font-medium"
      >
        {busy ? "Working…" : error ? "Try again" : `Clean ${chosen.length} account${chosen.length === 1 ? "" : "s"}`}
        <span className="rounded-full bg-lime px-4 py-2.5 text-sm text-ink">+{sol(lamports)}</span>
      </button>
      <p className="reveal px-2 text-center text-xs text-ink-faint">
        We check balances and test every step before your wallet asks you to sign.
        {sells > 0 && " Sales go through Jupiter at the best price it finds, and your wallet asks twice: once to sell, then to close."}
      </p>
    </div>
  );
}

const SELL_STEPS: { phase: Phase; label: string }[] = [
  { phase: "pricing", label: "Getting prices and testing the sales" },
  { phase: "sellSign", label: "Waiting for your wallet (sell)" },
  { phase: "selling", label: "Selling" },
];
const CLEAN_STEPS: { phase: Phase; label: string }[] = [
  { phase: "checking", label: "Checking your balances" },
  { phase: "testing", label: "Testing every step" },
  { phase: "signing", label: "Waiting for your wallet" },
  { phase: "sending", label: "Sending" },
];

function Progress({
  phase,
  progress,
  error,
  withSell,
}: {
  phase: Phase | null;
  progress: { done: number; total: number } | null;
  error: string | null;
  withSell: boolean;
}) {
  // With sales: the sell round first, then the close round.
  const STEPS = withSell ? [...SELL_STEPS, ...CLEAN_STEPS] : CLEAN_STEPS;
  const at = phase ? STEPS.findIndex((s) => s.phase === phase) : -1;
  return (
    <section className="glass-strong mt-2 rounded-[var(--r-card)] p-5" aria-live="polite">
      {error ? (
        <div className="flex items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/80 text-danger">
            <X className="size-4" strokeWidth={2.4} />
          </span>
          <p className="pt-1 text-[15px]">{error}</p>
        </div>
      ) : (
        <ol className="flex flex-col gap-3">
          {STEPS.map((s, i) => (
            <li key={s.phase} className={`flex items-center gap-3 transition-opacity ${i > at ? "opacity-35" : ""}`}>
              <span className={`grid size-8 place-items-center rounded-full ${i < at ? "bg-lime" : "bg-white/80"}`}>
                {i < at ? <Check className="size-4" strokeWidth={2.4} /> : i === at ? <Loader2 className="size-4 animate-spin" /> : <span className="size-1.5 rounded-full bg-ink-faint" />}
              </span>
              <span className="text-[15px]">
                {s.label}
                {(s.phase === "sending" || s.phase === "selling") && progress && s.phase === phase ? ` · ${progress.done} of ${progress.total} done` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
      {!error && (phase === "sellSign" || phase === "signing") && (
        <p className="mt-4 text-[13px] leading-snug text-ink-soft">
          Check your wallet. If no window opened, click your wallet&apos;s icon in the browser toolbar. Approve within a minute, or the
          network expires it.
        </p>
      )}
    </section>
  );
}

function ReceiptCard({ receipt, endpoint, onDone }: { receipt: Receipt; endpoint: string; onDone?: () => void }) {
  const { recovered, closed, burned, sold, soldLamports, txs, skipped } = receipt;
  const total = recovered + soldLamports;
  return (
    <div className="flex flex-col gap-3">
      <section className="tile-lime rounded-[var(--r-card)] p-6">
        <p className="text-sm text-ink-soft">{closed || sold ? "Done" : "Nothing went through"}</p>
        <h3 className="mt-1 text-[30px] font-semibold leading-tight tracking-tight">
          You recovered <CountUp value={sol(total)} />
        </h3>
        <p className="mt-2 text-[15px] text-ink-soft">
          {sold ? `${sold} coin${sold === 1 ? "" : "s"} sold for about ${sol(soldLamports)}. ` : ""}
          {closed} account{closed === 1 ? "" : "s"} closed{burned ? `, ${burned} dead token${burned === 1 ? "" : "s"} burned` : ""}
          {recovered ? `, giving back ${sol(recovered)}` : ""}. A tiny network fee comes off the total.
        </p>
      </section>

      <section className="glass rounded-[var(--r-card)] p-5">
        <p className="mb-2 text-sm font-medium">Transactions</p>
        <ul className="flex flex-col gap-2">
          {txs.map((t, i) => (
            <li key={i} className="flex items-center justify-between gap-3 text-[14px]">
              <span className="flex items-center gap-2">
                {t.signature && !t.error ? <Check className="size-4 text-gain" strokeWidth={2.4} /> : <X className="size-4 text-danger" strokeWidth={2.4} />}
                {t.kind === "sell" ? "Sale" : "Cleanup"} {i + 1} of {txs.length}
              </span>
              {t.signature ? (
                <a href={solscanTx(t.signature, endpoint)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-ink-soft underline-offset-2 hover:underline">
                  View on Solscan <ExternalLink className="size-3.5" />
                </a>
              ) : (
                <span className="text-ink-soft">{t.error}</span>
              )}
            </li>
          ))}
        </ul>
        {skipped.length > 0 && (
          <>
            <p className="mb-2 mt-4 text-sm font-medium">Skipped</p>
            <ul className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
              {skipped.map((s, i) => (
                <li key={i}>
                  <span className="font-medium text-ink">{s.label}</span>: {s.reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <button onClick={onDone} className="btn-dark h-14 text-[15px] font-medium">
        See my wallet now
      </button>
    </div>
  );
}
