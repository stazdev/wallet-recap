"use client";

import {
  Activity,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  Coins,
  Crown,
  Gem,
  Ghost,
  Lock,
  Network,
  Skull,
  Sparkles,
  TrendingUp,
  Trophy,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import type { CoinActivity, RecapCard } from "@/lib/types";
import { Attribution } from "./Attribution";
import { duplicateSymbols } from "@/lib/coins";
import { CoinFan } from "./ui/CoinFan";
import { CountUp } from "./ui/CountUp";
import { Illustration, type IllustrationKind } from "./ui/Illustration";
import { CoinName } from "./ui/CoinName";
import { TokenLogo } from "./ui/TokenLogo";

const ICONS: Record<string, typeof Coins> = {
  net: Coins,
  coins: Network,
  numbers: BarChart3,
  best: ArrowUpRight,
  worst: ArrowDownRight,
  type: UserRound,
  quiet: Sparkles,
  changed: ArrowUpDown,
  dead: Skull,
  miss: TrendingUp,
  diamond: Gem,
  graveyard: Ghost,
  locked: Lock,
  activity: Activity,
  most: Crown,
};

const ILLUSTRATED = new Set<IllustrationKind>(["net", "best", "worst", "numbers", "type", "quiet", "miss", "diamond", "graveyard", "locked"]);
function illustrationFor(card: RecapCard): IllustrationKind {
  if (card.id === "dead") return "graveyard";
  if (card.id === "most") return "net";
  if (card.id === "activity") return "numbers";
  if (card.id === "changed") return /\s-/.test(card.value ?? "") ? "worst" : "best";
  return ILLUSTRATED.has(card.id as IllustrationKind) ? (card.id as IllustrationKind) : "numbers";
}

/** Number colour from its sign ("+$12", "PUMP -3.9%"): gains green, losses red, else ink. */
function tone(value?: string) {
  if (!value) return "text-ink";
  if (/(^|\s)~?\+/.test(value)) return "text-gain";
  if (/(^|\s)~?-/.test(value)) return "text-danger";
  return "text-ink";
}

/** One full-height frosted story card. Children carry `.story-bit` for GSAP staggering. */
export function StoryCard({
  card,
  index,
  total,
  coins = [],
  onOpenCoins,
}: {
  card: RecapCard;
  index: number;
  total: number;
  coins?: CoinActivity[];
  onOpenCoins?: () => void;
}) {
  const Icon = ICONS[card.id] ?? Trophy;
  const lime = card.id === "type";

  return (
    <article
      className={`story-card relative flex h-full flex-col overflow-hidden rounded-[var(--r-card)] p-6 ${lime ? "tile-lime" : "glass-strong"}`}
    >
      {/* soft light sweep across the glass */}
      <div
        aria-hidden
        className="story-sheen pointer-events-none absolute -inset-x-1/2 -top-1/2 h-[200%] w-[60%] rotate-12 opacity-0"
        style={{ background: "linear-gradient(90deg, transparent, rgb(255 255 255 / 0.55), transparent)" }}
      />

      <div className="story-bit flex items-center justify-between">
        <span className="icon-chip">
          <Icon className="size-[18px]" strokeWidth={1.8} />
        </span>
        <span className="rounded-full bg-white/60 px-3 py-1 text-xs text-ink-soft">
          {index + 1} of {total}
        </span>
      </div>

      {card.id === "coins" && coins.length ? (
        <CoinsBody card={card} coins={coins} onOpen={onOpenCoins} />
      ) : (
        <>
          {/* Illustration fills the space between the top row and the text */}
          <div className="story-bit flex min-h-0 flex-1 items-center justify-center py-4">
            <Illustration kind={illustrationFor(card)} className="h-full max-h-[240px] w-full" />
          </div>
          <CardText card={card} />
        </>
      )}

      <div className="story-bit mt-8 flex items-center justify-between text-ink-soft">
        <span className="text-xs">Tap to continue</span>
        <Attribution />
      </div>
    </article>
  );
}

/** "Coins you traded": title on top, hub-and-spoke infographic in the middle. */
function CoinsBody({ card, coins, onOpen }: { card: RecapCard; coins: CoinActivity[]; onOpen?: () => void }) {
  // Pointer events stop here so opening the tree doesn't also skip to the next card.
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <>
      <div className="mt-5">
        <h2 className="story-bit text-[22px] font-medium leading-tight text-ink-soft">{card.title}</h2>
        {card.value && (
          <p className="story-bit mt-2 text-[40px] font-semibold leading-none tracking-tight">
            <CountUp value={card.value} />
          </p>
        )}
      </div>
      <button
        type="button"
        onPointerDown={stop}
        onPointerUp={stop}
        onClick={onOpen}
        aria-label={`See all ${coins.length} coins with buy and sell branches`}
        className="press flex min-h-0 flex-1 cursor-pointer items-center py-5 text-left"
      >
        <CoinFan coins={coins.slice(0, 8)} dupes={duplicateSymbols(coins)} />
      </button>
      <div className="story-bit flex items-center justify-between gap-3">
        {card.context && <p className="text-[15px] leading-snug text-ink-soft">{card.context}</p>}
        <button
          type="button"
          onPointerDown={stop}
          onPointerUp={stop}
          onClick={onOpen}
          className="press flex shrink-0 items-center gap-1 rounded-full bg-graphite py-2 pl-4 pr-3 text-sm font-medium text-white"
        >
          See all <ChevronRight className="size-4" strokeWidth={2} />
        </button>
      </div>
    </>
  );
}

function CardText({ card }: { card: RecapCard }) {
  return (
      <div>
        <h2 className="story-bit text-[22px] font-medium leading-tight text-ink-soft">{card.title}</h2>
        {card.value && (
          <p className={`story-bit mt-3 text-[clamp(44px,14vw,64px)] font-semibold leading-[0.95] tracking-tight ${tone(card.value)}`}>
            {/\d/.test(card.value) && card.id !== "type" && card.id !== "most" ? <CountUp value={card.value} /> : card.value}
          </p>
        )}
        {card.context && <p className="story-bit mt-4 text-[17px] leading-snug text-ink">{card.context}</p>}
        {card.token?.symbol && (
          <span className="story-bit mt-5 inline-flex items-center gap-2 rounded-full bg-white/70 py-1.5 pl-1.5 pr-4 text-sm font-medium">
            <TokenLogo src={card.token.logo} symbol={card.token.symbol} size={28} />
            <CoinName symbol={card.token.symbol} />
          </span>
        )}
        {card.cta && (
          // Stop pointer events so tapping the button doesn't also skip to the next card.
          <Link
            href={card.cta.href}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            className="story-bit press mt-5 flex w-fit items-center gap-1 rounded-full bg-graphite py-2.5 pl-5 pr-4 text-sm font-medium text-white"
          >
            {card.cta.label} <ChevronRight className="size-4" strokeWidth={2} />
          </Link>
        )}
      </div>
  );
}
