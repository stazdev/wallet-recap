"use client";

import { motion } from "framer-motion";
import type { RecapCard } from "@/lib/types";
import { Attribution } from "./Attribution";

/** Placeholder story card. Full-screen, mobile-first. Restyle from the UI reference. */
export function StoryCard({ card }: { card: RecapCard }) {
  return (
    <motion.section
      key={card.id}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -24 }}
      transition={{ duration: 0.35 }}
      className="flex min-h-[70vh] flex-col justify-center gap-4 rounded-3xl bg-neutral-900 p-8 text-white"
    >
      <h2 className="text-xl opacity-80">{card.title}</h2>
      {card.value && <p className="text-6xl font-bold">{card.value}</p>}
      {card.context && <p className="text-lg opacity-70">{card.context}</p>}
      <Attribution className="mt-auto" />
    </motion.section>
  );
}
