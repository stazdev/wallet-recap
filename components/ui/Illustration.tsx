"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef, type ReactNode } from "react";

/**
 * Flat, code-built illustrations for story cards and the loading screen.
 * No shadows, no gradients: lime, graphite and white shapes on the card.
 * Each one animates in with GSAP; `loop` keeps it moving (used while loading).
 */
export type IllustrationKind = "net" | "best" | "worst" | "numbers" | "type" | "quiet" | "loading";

const LIME = "#e4f98c";
const INK = "#2a2a28";
const WHITE = "#ffffff";
const SOFT = "rgb(255 255 255 / 0.65)";
const LINE = "rgb(42 42 40 / 0.12)";

export function Illustration({ kind, className = "" }: { kind: IllustrationKind; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);

  useGSAP(
    () => {
      const sel = gsap.utils.selector(ref);
      // Not every drawing has every part; skip missing ones so GSAP doesn't warn.
      const q = (s: string) => sel(s) as Element[];
      const has = (s: string) => q(s).length > 0;
      const tl = gsap.timeline({ defaults: { ease: "expo.out" } });

      // bars and stacks grow from the bottom
      if (has(".grow")) tl.fromTo(q(".grow"), { scaleY: 0, transformOrigin: "50% 100%" }, { scaleY: 1, duration: 1, stagger: 0.06 }, 0);
      // lines draw themselves
      q(".draw").forEach((el) => {
        const len = (el as unknown as SVGGeometryElement).getTotalLength?.() ?? 400;
        tl.fromTo(el, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: "power2.inOut" }, 0.15);
      });
      // fills and dots fade / pop in
      if (has(".fade")) tl.fromTo(q(".fade"), { opacity: 0 }, { opacity: 1, duration: 0.8 }, 0.5);
      if (has(".pop")) tl.fromTo(q(".pop"), { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.7, ease: "back.out(2.2)", stagger: 0.08 }, 0.7);
      // gentle idle motion
      if (has(".bob")) gsap.to(q(".bob"), { y: -6, duration: 1.8, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: 0.25 });
      if (has(".spin")) gsap.to(q(".spin"), { rotate: 360, transformOrigin: "50% 50%", duration: 14, ease: "none", repeat: -1 });

      if (kind === "loading" && has(".grow")) {
        // bars keep rising and settling while we wait
        gsap.to(q(".grow"), {
          scaleY: () => gsap.utils.random(0.35, 1),
          duration: 0.9,
          ease: "sine.inOut",
          stagger: { each: 0.1, repeat: -1, yoyo: true },
          delay: 1,
        });
      }
    },
    { scope: ref, dependencies: [kind] },
  );

  return (
    <svg ref={ref} viewBox="0 0 320 200" className={className} role="img" aria-hidden>
      {ART[kind]}
    </svg>
  );
}

/* ---------- Pieces ---------- */

function Coin({ x, y, r = 22, fill = WHITE, mark = true }: { x: number; y: number; r?: number; fill?: string; mark?: boolean }) {
  return (
    <g className="pop">
      <circle cx={x} cy={y} r={r} fill={fill} />
      {mark && <circle cx={x} cy={y} r={r * 0.62} fill="none" stroke={fill === INK ? "rgb(255 255 255 / 0.25)" : LINE} strokeWidth={2} />}
    </g>
  );
}

function Stack({ x, base, count, fill }: { x: number; base: number; count: number; fill: string }) {
  return (
    <g className="grow">
      {Array.from({ length: count }, (_, i) => (
        <g key={i}>
          <rect x={x - 30} y={base - (i + 1) * 14} width={60} height={14} rx={7} fill={fill} />
          <rect x={x - 30} y={base - (i + 1) * 14} width={60} height={14} rx={7} fill="none" stroke={fill === INK ? "rgb(255 255 255 / 0.18)" : LINE} />
        </g>
      ))}
    </g>
  );
}

function Grid() {
  return (
    <g>
      {[50, 90, 130, 170].map((y) => (
        <line key={y} x1={20} x2={300} y1={y} y2={y} stroke={LINE} strokeDasharray="3 6" />
      ))}
    </g>
  );
}

const ART: Record<IllustrationKind, ReactNode> = {
  // coin stacks: your week/month/year in one number
  net: (
    <>
      <ellipse cx={160} cy={178} rx={130} ry={10} fill={LINE} />
      <Stack x={88} base={176} count={4} fill={WHITE} />
      <Stack x={160} base={176} count={7} fill={LIME} />
      <Stack x={232} base={176} count={5} fill={INK} />
      <g className="bob">
        <Coin x={160} y={40} r={20} fill={WHITE} />
      </g>
      <g className="bob">
        <Coin x={248} y={52} r={13} fill={LIME} />
      </g>
    </>
  ),

  // rising line with a lime area
  best: (
    <>
      <Grid />
      <path className="fade" d="M20 170 L80 150 L130 156 L180 112 L230 92 L300 40 L300 180 L20 180 Z" fill={LIME} opacity={0.55} />
      <path className="draw" d="M20 170 L80 150 L130 156 L180 112 L230 92 L300 40" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <g className="pop">
        <circle cx={300} cy={40} r={11} fill={INK} />
        <circle cx={300} cy={40} r={4} fill={LIME} />
      </g>
      <g className="pop bob">
        <rect x={196} y={18} width={78} height={30} rx={15} fill={WHITE} />
        <path d="M214 38 L222 28 L230 38" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        <rect x={238} y={30} width={26} height={6} rx={3} fill={INK} opacity={0.8} />
      </g>
    </>
  ),

  // falling line
  worst: (
    <>
      <Grid />
      <path className="fade" d="M20 50 L80 62 L130 56 L180 104 L230 120 L300 168 L300 180 L20 180 Z" fill="#d9534f" opacity={0.08} />
      <path className="draw" d="M20 50 L80 62 L130 56 L180 104 L230 120 L300 168" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <g className="pop">
        <circle cx={300} cy={168} r={11} fill="#d9534f" />
        <circle cx={300} cy={168} r={4} fill={WHITE} />
      </g>
      <g className="pop bob">
        <rect x={40} y={86} width={78} height={30} rx={15} fill={WHITE} />
        <path d="M58 96 L66 106 L74 96" fill="none" stroke="#d9534f" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        <rect x={82} y={98} width={26} height={6} rx={3} fill={INK} opacity={0.8} />
      </g>
    </>
  ),

  // bar chart: trades, tokens, volume
  numbers: <Bars highlight={4} />,

  // badge for the trader type (on the lime card)
  type: (
    <>
      <g className="spin">
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <circle key={i} cx={160 + Math.cos(a) * 82} cy={100 + Math.sin(a) * 82} r={5} fill={INK} opacity={0.18} />;
        })}
      </g>
      <g className="pop">
        <circle cx={160} cy={100} r={62} fill={WHITE} />
        <circle cx={160} cy={100} r={46} fill={INK} />
        <path
          d="M160 74 L167.6 91.5 L186.6 93.3 L172.3 105.9 L176.5 124.5 L160 114.8 L143.5 124.5 L147.7 105.9 L133.4 93.3 L152.4 91.5 Z"
          fill={LIME}
        />
      </g>
      <g className="bob">
        <Coin x={58} y={60} r={14} fill={WHITE} mark={false} />
      </g>
      <g className="bob">
        <Coin x={266} y={146} r={18} fill={INK} />
      </g>
    </>
  ),

  // calm week: a moon and a flat line
  quiet: (
    <>
      <g className="pop bob">
        <circle cx={160} cy={78} r={44} fill={WHITE} />
        <circle cx={182} cy={64} r={40} fill={SOFT} />
      </g>
      <path className="draw" d="M20 160 C 80 150, 120 170, 160 160 S 240 150, 300 160" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <g className="pop">
        <circle cx={70} cy={40} r={4} fill={INK} />
        <circle cx={256} cy={34} r={5} fill={LIME} />
        <circle cx={240} cy={110} r={3} fill={INK} />
      </g>
    </>
  ),

  loading: <Bars highlight={3} />,
};

function Bars({ highlight }: { highlight: number }) {
  const heights = [60, 96, 74, 130, 108, 150, 88];
  return (
    <>
      <ellipse cx={160} cy={182} rx={140} ry={8} fill={LINE} />
      {heights.map((h, i) => (
        <rect
          key={i}
          className="grow"
          x={30 + i * 39}
          y={178 - h}
          width={28}
          height={h}
          rx={14}
          fill={i === highlight ? LIME : i % 2 ? INK : WHITE}
        />
      ))}
      <g className="bob">
        <Coin x={30 + highlight * 39 + 14} y={178 - heights[highlight] - 26} r={14} fill={WHITE} />
      </g>
    </>
  );
}
