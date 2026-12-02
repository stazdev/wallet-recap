import { usd, sol } from "@/lib/format";
import type { Bucket, WalletHealth } from "@/lib/types";
import { Attribution } from "./Attribution";

const LABELS: Record<Bucket, string> = {
  keep: "💰 Keep",
  sweep: "🧹 Sweep",
  dead: "🪦 Dead",
  empty: "♻️ Empty",
  cant_touch: "⚠️ Can't touch",
};

/** Placeholder wallet health screen. */
export function HealthBuckets({ health }: { health: WalletHealth }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(LABELS) as Bucket[]).map((b) => (
          <div key={b} className="rounded-2xl border border-neutral-700 p-4">
            <div className="text-sm opacity-70">{LABELS[b]}</div>
            <div className="text-3xl font-bold">{health.counts[b]}</div>
            <div className="text-sm opacity-60">{usd(health.valueUsd[b], { estimate: true })}</div>
          </div>
        ))}
      </div>
      <p>
        About <strong>{sol(health.recoverableLamports)}</strong> is locked in old accounts.
      </p>
      <Attribution />
    </div>
  );
}
