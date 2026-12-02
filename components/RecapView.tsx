"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowRight, Check, Loader2, RotateCcw, Share2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usd } from "@/lib/format";
import type { Period, Recap } from "@/lib/types";
import { Attribution } from "./Attribution";
import type { SharePayload } from "@/lib/share";
import { CoinTree } from "./CoinTree";
import { ShareSheet } from "./ShareSheet";
import { StoryCard } from "./StoryCard";
import { BigWord } from "./ui/BigWord";
import { CountUp } from "./ui/CountUp";
import { Illustration } from "./ui/Illustration";
import { useReveal } from "./ui/useReveal";

const CARD_MS = 6500;
const PERIOD_LABEL: Record<Period, string> = { week: "week", month: "month", year: "year" };
const PERIOD_TABS: { id: Period; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Wrapped" },
];

function asPeriod(p: string): Period {
  return p === "month" || p === "year" ? p : "week";
}

export function RecapView({ address, period: rawPeriod }: { address: string; period: string }) {
  const period = asPeriod(rawPeriod);
  const [result, setResult] = useState<{ key: string; recap?: Recap; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${address}:${period}:${attempt}`;

  useEffect(() => {
    let alive = true;
    fetch(`/api/recap?address=${encodeURIComponent(address)}&period=${period}`)
      .then(async (r) => {
        const body = await r.json();
        if (alive) setResult(r.ok ? { key, recap: body } : { key, error: body.error ?? "Something went wrong." });
      })
      .catch(() => alive && setResult({ key, error: "Couldn't reach the server." }));
    return () => {
      alive = false;
    };
  }, [address, period, key]);

  const current = result?.key === key ? result : null;

  if (current?.error) return <ErrorCard message={current.error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!current?.recap) return <Loading period={period} />;
  return <Story recap={current.recap} />;
}

/* ---------------- Loading ---------------- */

const STEPS = ["Fetching your trades", "Pricing your tokens", "Finding your best move"];

function Loading({ period }: { period: Period }) {
  const root = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);

  // Steps advance on a timer; the last one waits until the data actually arrives.
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1600);
    return () => clearInterval(t);
  }, []);

  useReveal(root);

  return (
    <main ref={root} className="flex flex-1 flex-col pb-4">
      <BigWord>{period === "year" ? "2026" : period === "month" ? "MONTH" : "WEEK"}</BigWord>

      {/* Animated chart so the top of the screen isn't empty while we wait */}
      <section className="reveal glass tile mb-3 flex min-h-[200px] flex-1 flex-col p-5">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs text-ink-soft">
            {period === "year" ? "2026 Wrapped" : period === "month" ? "Last 30 days" : "Last 7 days"}
          </span>
          <span className="flex items-center gap-1.5 text-xs text-ink-soft">
            <span className="size-2 animate-pulse rounded-full bg-lime-deep" /> Live from CoinGecko
          </span>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center pt-3">
          <Illustration kind="loading" className="h-full max-h-[220px] w-full" />
        </div>
      </section>

      <section className="reveal glass-strong rounded-[var(--r-card)] p-6">
        <p className="text-sm text-ink-soft">One moment</p>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-tight">
          Reading your {PERIOD_LABEL[period]}…
        </h1>
        <ol className="mt-6 flex flex-col gap-3">
          {STEPS.map((s, i) => (
            <li key={s} className={`flex items-center gap-3 transition-opacity duration-500 ${i > step ? "opacity-35" : ""}`}>
              <span className={`grid size-8 place-items-center rounded-full ${i < step ? "bg-lime" : "bg-white/80"}`}>
                {i < step ? (
                  <Check className="size-4" strokeWidth={2.4} />
                ) : i === step ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={2} />
                ) : (
                  <span className="size-1.5 rounded-full bg-ink-faint" />
                )}
              </span>
              <span className="text-[15px]">{s}</span>
            </li>
          ))}
        </ol>
        {period === "year" && <p className="mt-5 text-xs text-ink-faint">A full year can take up to a minute for busy wallets.</p>}
      </section>
    </main>
  );
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  return (
    <main ref={root} className="flex flex-1 flex-col justify-end pb-4">
      <section className="reveal glass-strong rounded-[var(--r-card)] p-6">
        <h1 className="text-[24px] font-semibold leading-tight">That didn&apos;t work</h1>
        <p className="mt-2 text-ink-soft">{message}</p>
        <div className="mt-6 flex gap-3">
          <button onClick={onRetry} className="btn-dark flex h-12 items-center gap-2 px-5 text-sm font-medium">
            <RotateCcw className="size-4" /> Try again
          </button>
          <Link href="/" className="glass press flex h-12 items-center rounded-full px-5 text-sm font-medium">
            Change wallet
          </Link>
        </div>
      </section>
    </main>
  );
}

/* ---------------- Story ---------------- */

function Story({ recap }: { recap: Recap }) {
  const total = recap.cards.length + 1; // + summary
  const [i, setI] = useState(0);
  const [coinsOpen, setCoinsOpen] = useState(false);
  const [shareCard, setShareCard] = useState<SharePayload | null>(null);
  const dir = useRef(1);
  const stage = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const progress = useRef<gsap.core.Tween | null>(null);
  const onSummary = i === recap.cards.length;

  const go = useCallback(
    (next: number) => {
      const n = Math.max(0, Math.min(total - 1, next));
      if (n === i) return;
      dir.current = n > i ? 1 : -1;
      setI(n);
    },
    [i, total],
  );

  // Card entrance + staggered content + light sweep, and the progress bar for auto-advance.
  useGSAP(
    () => {
      const card = stage.current?.querySelector<HTMLElement>(".story-card, .summary-card");
      if (!card) return;
      const d = dir.current;
      gsap
        .timeline()
        .fromTo(
          card,
          { xPercent: 22 * d, rotateY: -14 * d, scale: 0.92, opacity: 0, filter: "blur(14px)" },
          { xPercent: 0, rotateY: 0, scale: 1, opacity: 1, filter: "blur(0px)", duration: 0.85, ease: "expo.out", clearProps: "filter" },
        )
        .fromTo(
          card.querySelectorAll(".story-bit"),
          { y: 22, opacity: 0 },
          { y: 0, opacity: 1, stagger: 0.07, duration: 0.7, ease: "power3.out" },
          0.12,
        )
        .fromTo(card.querySelector(".story-sheen"), { xPercent: -120, opacity: 0.9 }, { xPercent: 320, opacity: 0, duration: 1.4, ease: "power2.inOut" }, 0.2);

      // fill bars: done = full, upcoming = empty, current animates
      const fills = gsap.utils.toArray<HTMLElement>(".bar-fill", bars.current);
      fills.forEach((f, j) => gsap.set(f, { scaleX: j < i ? 1 : 0 }));
      progress.current?.kill();
      if (!onSummary && fills[i]) {
        progress.current = gsap.to(fills[i], { scaleX: 1, duration: CARD_MS / 1000, ease: "none", onComplete: () => go(i + 1) });
      } else if (fills[i]) {
        gsap.to(fills[i], { scaleX: 1, duration: 0.4 });
      }
    },
    { dependencies: [i], scope: stage, revertOnUpdate: false },
  );

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (coinsOpen || shareCard) return;
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, i, coinsOpen, shareCard]);

  const openCoins = () => {
    progress.current?.pause();
    setCoinsOpen(true);
  };
  const closeCoins = () => {
    setCoinsOpen(false);
    progress.current?.resume();
  };

  // Share (header button and summary): the current card, or the headline card on the summary.
  useEffect(() => {
    const share = () => {
      const c = onSummary ? (recap.cards.find((k) => k.id === "net" || k.id === "quiet") ?? recap.cards[0]) : recap.cards[i];
      if (!c) return;
      progress.current?.pause();
      setShareCard({
        title: c.title,
        value: c.value,
        context: c.context,
        period: recap.period === "year" ? "2026 Wrapped" : recap.period === "month" ? "Last 30 days" : "Last 7 days",
        wallet: `${recap.address.slice(0, 4)}…${recap.address.slice(-4)}`,
        symbol: c.token?.symbol,
        logo: c.token?.logo,
      });
    };
    document.addEventListener("recap:share", share);
    return () => document.removeEventListener("recap:share", share);
  }, [i, recap, onSummary]);

  // Tap left third = back, elsewhere = next. Swipe horizontally. Hold to pause.
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    progress.current?.pause();
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    progress.current?.resume();
    if (!s || onSummary) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 50) return go(i + (dx < 0 ? 1 : -1));
    if (Date.now() - s.t > 400) return; // was a hold
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    go(e.clientX - rect.left < rect.width / 3 ? i - 1 : i + 1);
  };

  return (
    <main className="flex flex-1 flex-col pt-2">
      <div ref={bars} className="mb-3 flex gap-1.5 px-1">
        {Array.from({ length: total }, (_, j) => (
          <button key={j} onClick={() => go(j)} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/55" aria-label={`Card ${j + 1}`}>
            <span className="bar-fill block h-full origin-left scale-x-0 rounded-full bg-graphite" />
          </button>
        ))}
      </div>

      <div
        ref={stage}
        className="relative grid min-h-[520px] flex-1 select-none grid-rows-[1fr] [perspective:1200px]"
        style={{ height: "calc(100dvh - 230px)" }}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => progress.current?.resume()}
      >
        {onSummary ? (
          <Summary recap={recap} onReplay={() => go(0)} />
        ) : (
          <StoryCard key={i} card={recap.cards[i]} index={i} total={recap.cards.length} coins={recap.coins} onOpenCoins={openCoins} />
        )}
      </div>

      {coinsOpen && (
        <CoinTree
          coins={recap.coins}
          address={recap.address}
          periodLabel={recap.period === "year" ? "2026 Wrapped" : recap.period === "month" ? "Last 30 days" : "Last 7 days"}
          onClose={closeCoins}
        />
      )}

      {shareCard && (
        <ShareSheet
          card={shareCard}
          onClose={() => {
            setShareCard(null);
            progress.current?.resume();
          }}
        />
      )}
    </main>
  );
}

function Summary({ recap, onReplay }: { recap: Recap; onReplay: () => void }) {
  const t = recap.totals;
  const stats = [
    { label: "Net result", value: usd(t.netUsd, { sign: true, estimate: true }), lime: true },
    { label: "Trades", value: t.trades.toLocaleString("en-US") },
    { label: "Tokens", value: t.tokensTouched.toLocaleString("en-US") },
    { label: "Volume", value: usd(t.volumeUsd) },
  ];

  return (
    <section className="summary-card flex h-full flex-col gap-3">
      <div className="story-bit glass-strong rounded-[var(--r-card)] p-5">
        <p className="text-sm text-ink-soft">{recap.period === "year" ? "2026 Wrapped" : `This ${recap.period}`}</p>
        <h2 className="text-[26px] font-semibold leading-tight tracking-tight">
          {recap.traderType ? `You're ${recap.traderType}` : `That's your ${PERIOD_LABEL[recap.period]}`}
        </h2>
        {recap.truncated && (
          <p className="mt-2 text-xs text-ink-soft">This wallet trades a lot, so some trades weren&apos;t counted. Numbers are partial.</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <div key={s.label} className={`story-bit tile p-4 ${s.lime ? "tile-lime" : "glass"}`}>
            <p className="text-[13px] text-ink-soft">{s.label}</p>
            <p className="mt-6 text-[26px] font-semibold tracking-tight">
              <CountUp value={s.value} />
            </p>
          </div>
        ))}
      </div>

      <div className="story-bit glass flex gap-1 rounded-full p-1">
        {PERIOD_TABS.map((p) => (
          <Link
            key={p.id}
            href={`/recap/${recap.address}?period=${p.id}`}
            className={`flex-1 rounded-full py-2.5 text-center text-sm font-medium transition ${
              p.id === recap.period ? "bg-graphite text-white" : "text-ink-soft hover:bg-white/50"
            }`}
          >
            {p.label}
          </Link>
        ))}
      </div>

      <Link
        href={`/health/${recap.address}`}
        className="story-bit btn-dark mt-auto flex h-14 items-center justify-between pl-6 pr-2 text-[15px] font-medium"
      >
        Check wallet health
        <span className="grid size-10 place-items-center rounded-full bg-lime text-ink">
          <ArrowRight className="size-[18px]" strokeWidth={2} />
        </span>
      </Link>
      <div className="story-bit flex items-center justify-between px-2">
        <div className="flex gap-4">
          <button onClick={onReplay} className="flex items-center gap-1.5 text-sm text-ink-soft">
            <RotateCcw className="size-4" /> Replay
          </button>
          <button onClick={() => document.dispatchEvent(new CustomEvent("recap:share"))} className="flex items-center gap-1.5 text-sm text-ink-soft">
            <Share2 className="size-4" /> Share
          </button>
        </div>
        <Attribution />
      </div>
    </section>
  );
}
