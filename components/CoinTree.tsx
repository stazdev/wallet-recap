"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Wallet, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { shortAddress } from "@/lib/address";
import type { CoinActivity } from "@/lib/types";
import { coinAddress, duplicateSymbols, isDuplicate } from "@/lib/coins";
import { Attribution } from "./Attribution";
import { CoinName } from "./ui/CoinName";
import { TokenLogo } from "./ui/TokenLogo";

/* Geometry of one coin group (px). Everything is drawn from these, no measuring. */
const TRUNK_X = 28; // centre of the wallet hub; the trunk runs down from it
const COIN_X = 66; // dot where a coin hangs off the trunk
const SUB_X = 104; // dots for the bought / sold branches
const COIN_ROW = 44;
const SUB_ROW = 30;
const COIN_Y = COIN_ROW / 2;
const groupHeight = (branches: number) => COIN_ROW + SUB_ROW * branches + 12;
const branchY = (i: number) => COIN_ROW + SUB_ROW * i + SUB_ROW / 2;

const LIME_DOT = "#cbe85a";
const INK = "#2a2a28";

type Filter = "all" | "bought" | "sold";

function money(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `$${(n / 1_000).toFixed(0)}k`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(n >= 100 ? 0 : 2)}`;
}

/**
 * Full-screen "Coins you traded" tree: wallet → every coin → bought / sold branches.
 * Opens over the story; closes with the X, Escape, or tapping the dimmed edge.
 */
export function CoinTree({
  coins,
  address,
  periodLabel,
  onClose,
}: {
  coins: CoinActivity[];
  address: string;
  periodLabel: string;
  onClose: () => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const closing = useRef(false);

  // Bought / Sold keep only coins with that side, sorted by that side's USD.
  const shown = useMemo(() => {
    if (filter === "bought") return coins.filter((c) => c.buys > 0).sort((a, b) => b.buyUsd - a.buyUsd);
    if (filter === "sold") return coins.filter((c) => c.sells > 0).sort((a, b) => b.sellUsd - a.sellUsd);
    return coins;
  }, [coins, filter]);

  const pick = (f: Filter) => {
    setFilter((cur) => (cur === f && f !== "all" ? "all" : f));
    scroller.current?.scrollTo({ top: 0 });
  };
  const dupes = useMemo(() => duplicateSymbols(coins), [coins]);
  const totals = useMemo(
    () => coins.reduce((t, c) => ({ buy: t.buy + c.buyUsd, sell: t.sell + c.sellUsd, buys: t.buys + c.buys, sells: t.sells + c.sells }), { buy: 0, sell: 0, buys: 0, sells: 0 }),
    [coins],
  );

  // Slide the sheet up on open.
  useGSAP(
    () => {
      gsap.fromTo(sheet.current, { yPercent: 100 }, { yPercent: 0, duration: 0.7, ease: "expo.out" });
      gsap.fromTo(".tree-head", { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.06, delay: 0.25, ease: "power3.out" });
    },
    { scope: sheet },
  );

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    gsap.to(sheet.current, { yPercent: 100, duration: 0.45, ease: "power3.in", onComplete: onClose });
  };

  // Escape to close, and keep the page behind from scrolling.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(220_220_215/0.55)] backdrop-blur-sm" onClick={close} role="dialog" aria-modal aria-label="All coins you traded">
      {/* Fits the screen exactly: header and footer stay put, only the tree scrolls */}
      <div
        ref={sheet}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[calc(100dvh-24px)] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[var(--r-card)] bg-[#f4f4f1]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between px-5 pt-5">
          <div className="tree-head">
            <p className="text-sm text-ink-soft">{periodLabel}</p>
            <h2 className="text-[26px] font-semibold leading-tight tracking-tight">
              {coins.length} coin{coins.length === 1 ? "" : "s"} traded
            </h2>
          </div>
          <button onClick={close} className="icon-btn press size-11" aria-label="Close">
            <X className="size-5" strokeWidth={1.8} />
          </button>
        </div>

        <div className="tree-head mt-4 grid shrink-0 grid-cols-2 gap-2 px-5">
          <button
            onClick={() => pick("bought")}
            aria-pressed={filter === "bought"}
            className={`press rounded-[20px] p-3 text-left transition-colors ${filter === "bought" ? "tile-lime" : "glass"}`}
          >
            <p className="text-xs text-ink-soft">Bought</p>
            <p className="text-[20px] font-semibold tracking-tight">{money(totals.buy)}</p>
            <p className="text-xs text-ink-soft">{totals.buys.toLocaleString("en-US")} buy{totals.buys === 1 ? "" : "s"}</p>
          </button>
          <button
            onClick={() => pick("sold")}
            aria-pressed={filter === "sold"}
            className={`press rounded-[20px] p-3 text-left transition-colors ${filter === "sold" ? "bg-graphite text-white" : "glass"}`}
          >
            <p className={`text-xs ${filter === "sold" ? "text-white/70" : "text-ink-soft"}`}>Sold</p>
            <p className="text-[20px] font-semibold tracking-tight">{money(totals.sell)}</p>
            <p className={`text-xs ${filter === "sold" ? "text-white/70" : "text-ink-soft"}`}>
              {totals.sells.toLocaleString("en-US")} sell{totals.sells === 1 ? "" : "s"}
            </p>
          </button>
        </div>

        <div className="tree-head mt-3 flex shrink-0 gap-1 px-5">
          {(["all", "bought", "sold"] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => pick(f)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${filter === f ? "bg-graphite text-white" : "bg-white/70 text-ink-soft"}`}
            >
              {f === "all" ? "All" : f === "bought" ? "Bought" : "Sold"}
            </button>
          ))}
        </div>

        {/* Tree */}
        <div ref={scroller} className="hide-scrollbar mt-4 min-h-0 flex-1 overflow-y-auto px-5 pb-6">
          <div className="flex items-center gap-3">
            <span className="grid size-14 shrink-0 place-items-center rounded-[18px] bg-lime">
              <Wallet className="size-6" strokeWidth={1.8} />
            </span>
            <span className="text-sm font-medium">{shortAddress(address)}</span>
          </div>

          <div key={filter}>
            {shown.map((c, i) => (
              <CoinGroup
                key={c.address}
                coin={c}
                mode={filter}
                last={i === shown.length - 1}
                showAddress={isDuplicate(dupes, c.symbol)}
                scroller={scroller}
              />
            ))}
          </div>
          {!shown.length && <p className="mt-6 text-sm text-ink-soft">No coins here for this period.</p>}
        </div>

        {/* Pinned footer: attribution is always visible */}
        <div className="flex shrink-0 items-center justify-between border-t border-black/5 px-5 pt-3 pb-[max(env(safe-area-inset-bottom),14px)]">
          <span className="text-xs text-ink-soft">
            {shown.length} coin{shown.length === 1 ? "" : "s"}
            {filter === "bought" ? " bought" : filter === "sold" ? " sold" : ""}
          </span>
          <Attribution />
        </div>
      </div>
    </div>
  );
}

function CoinGroup({
  coin,
  mode,
  last,
  showAddress,
  scroller,
}: {
  coin: CoinActivity;
  mode: Filter;
  last: boolean;
  showAddress: boolean;
  scroller: RefObject<HTMLDivElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Draw this group's branches the first time it scrolls into view.
  useGSAP(
    () => {
      const q = gsap.utils.selector(ref);
      const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });
      q(".tree-line").forEach((el, i) => {
        const len = (el as unknown as SVGGeometryElement).getTotalLength?.() ?? 80;
        tl.fromTo(el, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.45 }, i === 0 ? 0 : 0.15 + i * 0.08);
      });
      tl.fromTo(q(".tree-dot"), { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.35, ease: "back.out(3)", stagger: 0.06 }, 0.3);
      tl.fromTo(q(".tree-text"), { x: -10, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, stagger: 0.06 }, 0.3);

      // Play once, the first time this group scrolls into the sheet's view.
      const io = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          tl.play();
          io.disconnect();
        },
        { root: scroller.current, rootMargin: "0px 0px -5% 0px" },
      );
      if (ref.current) io.observe(ref.current);
      return () => io.disconnect();
    },
    { scope: ref },
  );

  const all = [
    { key: "bought", label: "Bought", count: coin.buys, word: "buy", usd: coin.buyUsd, dot: LIME_DOT },
    { key: "sold", label: "Sold", count: coin.sells, word: "sell", usd: coin.sellUsd, dot: INK },
  ];
  // All: both branches. Bought / Sold: only that branch.
  const branches = all.filter((b) => mode === "all" || b.key === mode).map((b, i) => ({ ...b, y: branchY(i) }));
  const height = groupHeight(branches.length);
  const headline =
    mode === "bought"
      ? `${money(coin.buyUsd)} bought`
      : mode === "sold"
        ? `${money(coin.sellUsd)} sold`
        : `${coin.buys + coin.sells} trade${coin.buys + coin.sells === 1 ? "" : "s"} · ${money(coin.volumeUsd)}`;

  return (
    <div ref={ref} className="relative" style={{ height }}>
      <svg className="absolute left-0 top-0 overflow-visible" width={SUB_X + 8} height={height} aria-hidden>
        {/* trunk: continues to the next coin unless this is the last one */}
        <path className="tree-line" d={`M ${TRUNK_X} 0 L ${TRUNK_X} ${last ? COIN_Y - 10 : height}`} stroke={INK} strokeWidth={1.5} fill="none" />
        {/* trunk → coin */}
        <path
          className="tree-line"
          d={`M ${TRUNK_X} ${COIN_Y - 14} C ${TRUNK_X} ${COIN_Y - 2}, ${TRUNK_X + 12} ${COIN_Y}, ${COIN_X} ${COIN_Y}`}
          stroke={INK}
          strokeWidth={1.5}
          fill="none"
          strokeLinecap="round"
        />
        {/* coin → bought / sold */}
        {branches.map((b) => (
          <path
            key={b.label}
            className="tree-line"
            d={`M ${COIN_X} ${COIN_Y} C ${COIN_X} ${b.y - 6}, ${COIN_X + 10} ${b.y}, ${SUB_X} ${b.y}`}
            stroke={INK}
            strokeOpacity={b.count ? 1 : 0.25}
            strokeWidth={1.25}
            fill="none"
            strokeLinecap="round"
          />
        ))}
        <circle className="tree-dot" cx={COIN_X} cy={COIN_Y} r={5} fill={INK} />
        {branches.map((b) => (
          <circle key={b.label} className="tree-dot" cx={SUB_X} cy={b.y} r={3.5} fill={b.count ? b.dot : "rgb(42 42 40 / 0.2)"} />
        ))}
      </svg>

      {/* coin row */}
      <div className="tree-text absolute right-0 flex items-center gap-2 whitespace-nowrap" style={{ left: COIN_X + 10, top: 0, height: COIN_ROW }}>
        <TokenLogo src={coin.logo} symbol={coin.symbol} size={26} />
        <span className="flex min-w-0 flex-col leading-tight">
          <CoinName symbol={coin.symbol} className="text-[16px] font-semibold" />
          {showAddress && (
            // Same name as another coin: show which one, linked to Solscan.
            <a
              href={`https://solscan.io/token/${coin.address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="truncate font-mono text-[11px] text-ink-faint underline-offset-2 hover:underline"
            >
              {coinAddress(coin.address)}
            </a>
          )}
        </span>
        <span className="shrink-0 text-ink-faint">–</span>
        <span className="shrink-0 text-[13px] text-ink-soft">{headline}</span>
      </div>

      {/* bought / sold rows */}
      {branches.map((b) => (
        <div
          key={b.label}
          className={`tree-text absolute right-0 flex items-baseline gap-2 whitespace-nowrap text-[13px] ${b.count ? "" : "opacity-40"}`}
          style={{ left: SUB_X + 12, top: b.y - SUB_ROW / 2, height: SUB_ROW, lineHeight: `${SUB_ROW}px` }}
        >
          <span className="w-[52px] shrink-0 font-medium">{b.label}</span>
          {b.count ? (
            <>
              <span className="text-ink-soft">
                {b.count} {b.word}
                {b.count > 1 ? "s" : ""}
              </span>
              <span className="ml-auto font-medium tabular-nums">{money(b.usd)}</span>
            </>
          ) : (
            <span className="text-ink-soft">none</span>
          )}
        </div>
      ))}
    </div>
  );
}
