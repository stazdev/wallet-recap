"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useState } from "react";
import type { WalletHealth } from "@/lib/types";
import { CleanupPreview } from "./CleanupPreview";
import { HealthBuckets } from "./HealthBuckets";

export function HealthView({ address }: { address: string }) {
  const { publicKey } = useWallet();
  const [health, setHealth] = useState<WalletHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/health?address=${encodeURIComponent(address)}`)
      .then(async (r) => {
        const body = await r.json();
        if (!alive) return;
        if (!r.ok) setError(body.error ?? "Something went wrong.");
        else setHealth(body);
      })
      .catch(() => alive && setError("Couldn't reach the server."));
    return () => {
      alive = false;
    };
  }, [address]);

  if (error) return <p className="text-red-400">{error}</p>;
  if (!health) return <p className="opacity-70">Checking your token accounts…</p>;

  const isOwner = publicKey?.toBase58() === address;
  return (
    <div className="flex flex-col gap-6">
      <HealthBuckets health={health} />
      {isOwner ? (
        <CleanupPreview accounts={health.accounts} />
      ) : (
        <p className="text-sm opacity-70">Connect this wallet to clean it up.</p>
      )}
    </div>
  );
}
