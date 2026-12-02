"use client";

import { useState } from "react";
import type { ClassifiedAccount } from "@/lib/types";

/**
 * Placeholder cleanup preview (Day 6).
 * Safety rules: list every action, never pre-select Keep, burns need the checkbox.
 */
export function CleanupPreview({ accounts }: { accounts: ClassifiedAccount[] }) {
  const candidates = accounts.filter((a) => a.bucket === "empty" || a.bucket === "dead");
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(candidates.filter((a) => a.bucket === "empty").map((a) => a.account)),
  );
  const [understood, setUnderstood] = useState(false);
  const hasBurn = candidates.some((a) => a.bucket === "dead" && selected.has(a.account));

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {candidates.map((a) => (
          <li key={a.account} className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={selected.has(a.account)}
              onChange={(e) =>
                setSelected((s) => {
                  const next = new Set(s);
                  if (e.target.checked) next.add(a.account);
                  else next.delete(a.account);
                  return next;
                })
              }
            />
            <span>
              {a.bucket === "dead" ? "Burn and close" : "Close"} {a.symbol ?? a.mint.slice(0, 6)} — {a.reason}
            </span>
          </li>
        ))}
      </ul>
      {hasBurn && (
        <label className="flex gap-2">
          <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />I understand
          burning can&apos;t be undone.
        </label>
      )}
      <button disabled={selected.size === 0 || (hasBurn && !understood)} className="rounded-xl bg-white px-4 py-3 text-black disabled:opacity-40">
        Review and sign (not wired yet)
      </button>
    </div>
  );
}
