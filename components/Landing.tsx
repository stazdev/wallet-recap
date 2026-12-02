"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isSolanaAddress } from "@/lib/address";
import type { Period } from "@/lib/types";

const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "year", label: "2026 Wrapped" },
];

/** Placeholder landing + period picker. Restyle from the UI reference. */
export function Landing({ demoWallet }: { demoWallet?: string }) {
  const router = useRouter();
  const { publicKey } = useWallet();
  const [typed, setAddress] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("year"); // Wrapped is the headline in December
  // Connected wallet fills the field until the user types something else.
  const address = typed ?? publicKey?.toBase58() ?? "";
  const valid = isSolanaAddress(address.trim());

  const go = (a: string) => router.push(`/recap/${a}?period=${period}`);

  return (
    <div className="flex flex-col gap-4">
      <input
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="Paste a Solana wallet address"
        className="rounded-xl border border-neutral-600 bg-transparent px-4 py-3"
      />
      <WalletMultiButton />
      <div className="grid grid-cols-3 gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            className={`rounded-xl border px-3 py-4 text-sm ${period === p.id ? "border-white" : "border-neutral-700 opacity-70"}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <button
        disabled={!valid}
        onClick={() => go(address.trim())}
        className="rounded-xl bg-white px-4 py-3 font-semibold text-black disabled:opacity-40"
      >
        Show my recap
      </button>
      {demoWallet && (
        <button onClick={() => go(demoWallet)} className="text-sm underline opacity-70">
          Try a demo wallet
        </button>
      )}
    </div>
  );
}
