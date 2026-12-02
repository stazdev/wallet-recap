"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ChevronRight, Coins, Loader2, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { sol } from "@/lib/format";
import type { WalletHealth } from "@/lib/types";
import { Attribution } from "./Attribution";
import { CleanupPreview } from "./CleanupPreview";
import { HealthBuckets } from "./HealthBuckets";
import { BigWord } from "./ui/BigWord";
import { useReveal } from "./ui/useReveal";

export function HealthView({ address }: { address: string }) {
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const [result, setResult] = useState<{ health?: WalletHealth; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/health?address=${encodeURIComponent(address)}`)
      .then(async (r) => {
        const body = await r.json();
        if (alive) setResult(r.ok ? { health: body } : { error: body.error ?? "Something went wrong." });
      })
      .catch(() => alive && setResult({ error: "Couldn't reach the server." }));
    return () => {
      alive = false;
    };
  }, [address, attempt]);

  useReveal(root, [result]);

  const health = result?.health;
  const isOwner = publicKey?.toBase58() === address;

  // Scroll to the cleanup section (from the locked-SOL pill, or a #cleanup link),
  // waiting for it if the data is still loading.
  const wantsCleanup = useRef(false);
  const scrollToCleanup = () => {
    const el = document.getElementById("cleanup");
    if (!el) {
      wantsCleanup.current = true;
      return;
    }
    wantsCleanup.current = false;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (window.location.hash === "#cleanup") wantsCleanup.current = true;
  }, []);

  useEffect(() => {
    const el = document.getElementById("cleanup");
    if (!el) return;
    if (wantsCleanup.current) {
      const t = setTimeout(scrollToCleanup, 150); // after the entrance animation starts
      return () => clearTimeout(t);
    }
  }, [health]);

  return (
    <main ref={root} className="flex flex-1 flex-col">
      <BigWord>HEALTH</BigWord>

      <div className="reveal mb-3 pl-1">
        <p className="text-xs text-ink-soft">Wallet health</p>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">What&apos;s in your wallet</h1>
      </div>

      {result?.error ? (
        <section className="reveal glass-strong rounded-[var(--r-card)] p-6">
          <p className="text-ink-soft">{result.error}</p>
          <button onClick={() => setAttempt((n) => n + 1)} className="btn-dark mt-4 flex h-12 items-center gap-2 px-5 text-sm font-medium">
            <RotateCcw className="size-4" /> Try again
          </button>
        </section>
      ) : !health ? (
        <section className="reveal glass flex items-center gap-3 rounded-full p-2 pr-5">
          <span className="icon-chip">
            <Loader2 className="size-[18px] animate-spin" strokeWidth={1.8} />
          </span>
          <span className="text-[15px]">Checking your token accounts…</span>
        </section>
      ) : (
        <>
          {/* "Preset" pill: locked SOL */}
          <button type="button" onClick={scrollToCleanup} className="reveal glass press mb-3 flex items-center gap-3 rounded-full p-2 pr-5 text-left">
            <span className="icon-chip">
              <Coins className="size-[18px]" strokeWidth={1.8} />
            </span>
            <span className="flex-1 leading-tight">
              {health.recoverableLamports > 0 ? (
                <>
                  <span className="block text-[11px] text-ink-faint">Locked in old accounts</span>
                  <span className="block text-[15px] font-medium">About {sol(health.recoverableLamports)} you can get back</span>
                </>
              ) : health.counts.sweep > 0 ? (
                <>
                  <span className="block text-[11px] text-ink-faint">Small coins you can still sell</span>
                  <span className="block text-[15px] font-medium">
                    Sell {health.counts.sweep} here to free about {sol(health.sweepLamports)}
                  </span>
                </>
              ) : (
                <>
                  <span className="block text-[11px] text-ink-faint">Locked in old accounts</span>
                  <span className="block text-[15px] font-medium">Nothing locked. Your wallet is tidy.</span>
                </>
              )}
            </span>
            <ChevronRight className="size-5 text-ink-soft" strokeWidth={1.8} />
          </button>

          <HealthBuckets health={health} />

          {health.counts.cant_touch > 0 && (
            <p className="reveal mt-3 px-2 text-xs text-ink-soft">
              {health.counts.cant_touch} token{health.counts.cant_touch > 1 ? "s are" : " is"} frozen or locked, so we leave{" "}
              {health.counts.cant_touch > 1 ? "them" : "it"} alone.
            </p>
          )}

          <section id="cleanup" className="mt-6 scroll-mt-6">
            <div className="reveal mb-3 flex items-end justify-between pl-1">
              <div>
                <p className="text-xs text-ink-soft">Cleanup</p>
                <h2 className="text-[22px] font-semibold leading-tight tracking-tight">Start fresh</h2>
              </div>
            </div>

            {isOwner ? (
              <CleanupPreview
                key={attempt}
                accounts={health.accounts}
                onDone={() => {
                  // Reload with fresh balances after a cleanup.
                  setResult(null);
                  setAttempt((n) => n + 1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ) : (
              <div className="reveal glass-strong rounded-[var(--r-card)] p-5">
                <p className="text-[15px]">Connect this wallet to clean it up. You&apos;ll see every step before anything happens.</p>
                <button onClick={() => setVisible(true)} className="btn-dark mt-4 h-12 px-6 text-sm font-medium">
                  Connect wallet
                </button>
              </div>
            )}
          </section>
        </>
      )}

      <div className="reveal mt-5 flex items-center justify-between px-2">
        <Link href={`/recap/${address}?period=year`} className="text-sm text-ink-soft">
          Back to recap
        </Link>
        <Attribution />
      </div>
    </main>
  );
}
