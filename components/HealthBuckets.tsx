"use client";

import { Archive, Ban, Skull, Sparkles, Wallet } from "lucide-react";
import { usd } from "@/lib/format";
import type { Bucket, WalletHealth } from "@/lib/types";
import { CountUp } from "./ui/CountUp";

export const BUCKETS: Record<Bucket, { label: string; hint: string; icon: typeof Wallet }> = {
  keep: { label: "Keep", hint: "Worth holding", icon: Wallet },
  sweep: { label: "Sweep", hint: "Small but sellable", icon: Sparkles },
  dead: { label: "Dead", hint: "Can't really sell", icon: Skull },
  empty: { label: "Empty", hint: "Nothing inside", icon: Archive },
  cant_touch: { label: "Can't touch", hint: "Frozen or locked", icon: Ban },
};

const ORDER: Bucket[] = ["keep", "dead", "empty", "sweep"];

/** Four tiles like the reference grid. Keep is the lime tile. */
export function HealthBuckets({ health }: { health: WalletHealth }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {ORDER.map((b) => {
        const { label, hint, icon: Icon } = BUCKETS[b];
        const lime = b === "keep";
        return (
          <div key={b} className={`reveal tile flex h-[150px] flex-col justify-between p-4 ${lime ? "tile-lime" : "glass"}`}>
            <div className="flex items-start justify-between">
              <span className="icon-chip">
                <Icon className="size-[18px]" strokeWidth={1.8} />
              </span>
              <span className="text-[34px] font-semibold leading-none tracking-tight">
                <CountUp value={String(health.counts[b])} />
              </span>
            </div>
            <div className="leading-tight">
              <div className="text-[17px] font-medium">{label}</div>
              <div className="mt-1 text-[13px] text-ink-soft">
                {b === "keep" || b === "sweep" ? usd(health.valueUsd[b], { estimate: true }) : hint}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
