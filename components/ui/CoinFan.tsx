"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Wallet } from "lucide-react";
import { useRef } from "react";
import { coinAddress, isDuplicate } from "@/lib/coins";
import type { CoinActivity } from "@/lib/types";
import { CoinName } from "./CoinName";
import { TokenLogo } from "./TokenLogo";

const ROW = 40; // px per coin row
const HUB = 56; // hub diameter
const FAN_W = 92; // width of the curve area; rows start right after it

/** "$1.2k" style money for tight rows. */
function compactUsd(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return `$${n.toFixed(n >= 100 ? 0 : 2)}`;
}

function describe(c: CoinActivity) {
  const parts = [];
  if (c.buys) parts.push(`${c.buys} buy${c.buys > 1 ? "s" : ""}`);
  if (c.sells) parts.push(`${c.sells} sell${c.sells > 1 ? "s" : ""}`);
  return parts.join(" · ");
}

/**
 * Hub-and-spoke infographic: the wallet on the left, a curved line drawn out to
 * every coin traded in the period, each with a one-line summary. Flat ink lines.
 */
export function CoinFan({ coins, dupes }: { coins: CoinActivity[]; dupes?: Set<string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const h = coins.length * ROW;
  const cy = h / 2;

  useGSAP(
    () => {
      const q = gsap.utils.selector(ref);
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(q(".fan-hub"), { scale: 0 }, { scale: 1, duration: 0.6, ease: "back.out(2)" }, 0.1);
      q(".fan-line").forEach((el, i) => {
        const len = (el as unknown as SVGGeometryElement).getTotalLength?.() ?? 120;
        tl.fromTo(el, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.7, ease: "power2.inOut" }, 0.35 + i * 0.09);
      });
      tl.fromTo(q(".fan-dot"), { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.4, ease: "back.out(3)", stagger: 0.09 }, 0.8);
      tl.fromTo(q(".fan-row"), { x: -14, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, stagger: 0.09 }, 0.85);
    },
    // Key on the coin addresses, not the array, so a parent re-render doesn't replay it.
    { scope: ref, dependencies: [coins.map((c) => c.address).join()] },
  );

  return (
    <div ref={ref} className="relative w-full" style={{ height: h }}>
      {/* curves */}
      <svg className="absolute left-0 top-0" width={FAN_W} height={h} viewBox={`0 0 ${FAN_W} ${h}`} aria-hidden>
        {coins.map((c, i) => {
          const y = i * ROW + ROW / 2;
          return (
            <g key={c.address}>
              <path
                className="fan-line"
                d={`M ${HUB - 4} ${cy} C ${HUB + 18} ${cy}, ${FAN_W - 30} ${y}, ${FAN_W - 6} ${y}`}
                fill="none"
                stroke="#2a2a28"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
              <circle className="fan-dot" cx={FAN_W - 6} cy={y} r={3.5} fill={i === 0 ? "#cbe85a" : "#2a2a28"} />
            </g>
          );
        })}
      </svg>

      {/* hub: the wallet */}
      <div
        className="fan-hub absolute left-0 grid place-items-center rounded-[18px] bg-lime"
        style={{ top: cy - HUB / 2, width: HUB, height: HUB }}
      >
        <Wallet className="size-6" strokeWidth={1.8} />
      </div>

      {/* rows */}
      <ul className="absolute right-0 top-0" style={{ left: FAN_W + 4 }}>
        {coins.map((c) => (
          <li key={c.address} className="fan-row flex items-center gap-1.5 whitespace-nowrap" style={{ height: ROW }}>
            <TokenLogo src={c.logo} symbol={c.symbol} size={22} />
            <span className="flex max-w-[34%] shrink-0 flex-col leading-tight">
              <CoinName symbol={c.symbol} className="text-[15px] font-semibold" />
              {dupes && isDuplicate(dupes, c.symbol) && (
                <span className="truncate font-mono text-[10px] text-ink-faint">{coinAddress(c.address)}</span>
              )}
            </span>
            <span className="shrink-0 text-ink-faint">–</span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-soft">{describe(c)}</span>
            <span className="shrink-0 text-[13px] font-medium tabular-nums">{compactUsd(c.volumeUsd)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
