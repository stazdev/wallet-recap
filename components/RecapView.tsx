"use client";

import { AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Recap } from "@/lib/types";
import { StoryCard } from "./StoryCard";

/** Placeholder story flow: loading steps → tap-through cards → link to health. */
export function RecapView({ address, period }: { address: string; period: string }) {
  const [recap, setRecap] = useState<Recap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch(`/api/recap?address=${encodeURIComponent(address)}&period=${encodeURIComponent(period)}`)
      .then(async (r) => {
        const body = await r.json();
        if (!alive) return;
        if (!r.ok) setError(body.error ?? "Something went wrong.");
        else setRecap(body);
      })
      .catch(() => alive && setError("Couldn't reach the server."));
    return () => {
      alive = false;
    };
  }, [address, period]);

  if (error) return <p className="text-red-400">{error}</p>;
  if (!recap) return <p className="opacity-70">Reading your {period === "year" ? "year" : period}… (fetching trades → pricing tokens → finding your best move)</p>;

  const card = recap.cards[i];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1">
        {recap.cards.map((c, j) => (
          <div key={c.id} className={`h-1 flex-1 rounded ${j <= i ? "bg-white" : "bg-neutral-700"}`} />
        ))}
      </div>
      <div onClick={() => setI((n) => Math.min(n + 1, recap.cards.length - 1))}>
        <AnimatePresence mode="wait">{card && <StoryCard key={card.id} card={card} />}</AnimatePresence>
      </div>
      {i === recap.cards.length - 1 && (
        <Link href={`/health/${address}`} className="rounded-xl bg-white px-4 py-3 text-center font-semibold text-black">
          Check wallet health
        </Link>
      )}
    </div>
  );
}
