"use client";

import { Archive, ShieldAlert, Skull } from "lucide-react";
import { useState } from "react";
import { sol } from "@/lib/format";
import type { ClassifiedAccount } from "@/lib/types";
import { Toggle } from "./ui/Toggle";

/**
 * Cleanup preview (signing is wired on Day 6).
 * Safety rules: list every action, never pre-select Keep, burns need explicit consent.
 */
export function CleanupPreview({ accounts }: { accounts: ClassifiedAccount[] }) {
  const candidates = accounts.filter((a) => a.bucket === "empty" || a.bucket === "dead");
  // Only empty accounts start selected; burning dead tokens is always opt-in.
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(candidates.filter((a) => a.bucket === "empty").map((a) => a.account)),
  );
  const [understood, setUnderstood] = useState(false);

  const chosen = candidates.filter((a) => selected.has(a.account));
  const burns = chosen.filter((a) => a.bucket === "dead").length;
  const lamports = chosen.reduce((s, a) => s + a.lamports, 0);

  const toggle = (account: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(account);
      else next.delete(account);
      return next;
    });

  if (!candidates.length) {
    return (
      <div className="reveal glass-strong rounded-[var(--r-card)] p-5 text-[15px]">
        Nothing to clean. Your wallet is already tidy.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {candidates.map((a) => {
        const dead = a.bucket === "dead";
        const Icon = dead ? Skull : Archive;
        return (
          <div key={a.account} className="reveal glass tile flex items-center gap-3 p-3 pr-4">
            <span className="icon-chip">
              <Icon className="size-[18px]" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[15px] font-medium">
                {dead ? "Burn and close" : "Close"} · {a.symbol ?? `${a.mint.slice(0, 4)}…${a.mint.slice(-4)}`}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-soft">{a.reason}</div>
            </div>
            <Toggle checked={selected.has(a.account)} onChange={(v) => toggle(a.account, v)} label={`Select ${a.symbol ?? a.mint}`} />
          </div>
        );
      })}

      {burns > 0 && (
        <div className="reveal tile flex items-center gap-3 border border-danger/20 bg-white/60 p-3 pr-4 backdrop-blur-xl">
          <span className="icon-chip text-danger">
            <ShieldAlert className="size-[18px]" strokeWidth={1.8} />
          </span>
          <p className="flex-1 text-[13.5px] leading-snug">
            I understand burning {burns} token{burns > 1 ? "s" : ""} can&apos;t be undone.
          </p>
          <Toggle checked={understood} onChange={setUnderstood} label="I understand burning can't be undone" />
        </div>
      )}

      <button
        disabled={chosen.length === 0 || (burns > 0 && !understood)}
        className="reveal btn-dark mt-2 flex h-14 items-center justify-between pl-6 pr-2 text-[15px] font-medium"
      >
        Review and sign
        <span className="rounded-full bg-lime px-4 py-2.5 text-sm text-ink">+{sol(lamports)}</span>
      </button>
      <p className="reveal px-2 text-center text-xs text-ink-faint">
        Every step is tested before you sign. Signing comes in the next build.
      </p>
    </div>
  );
}
