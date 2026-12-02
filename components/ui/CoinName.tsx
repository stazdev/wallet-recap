"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { REAL_MINTS } from "@/lib/coins";

const POPUP_W = 232;

/**
 * Coin name. Copycats ("fake SOL") get a red "fake" and a warning icon whose popup
 * explains it. Hover or focus on desktop, tap on phones.
 */
export function CoinName({ symbol, className = "" }: { symbol: string; className?: string }) {
  const fake = symbol.startsWith("fake ");
  const name = fake ? symbol.slice(5) : symbol;
  return (
    <span className="flex min-w-0 items-center gap-1">
      <span className={`truncate ${className}`}>
        {fake && <span className="text-danger">fake </span>}
        {name}
      </span>
      {fake && <FakeWarning name={name} />}
    </span>
  );
}

function FakeWarning({ name }: { name: string }) {
  const [pos, setPos] = useState<{ left: number; top: number; arrow: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const lastPointer = useRef<string>("mouse");
  const real = REAL_MINTS[name.replace(/^\$/, "").trim().toUpperCase()];

  const show = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const center = r.left + r.width / 2;
    // keep the popup on screen; the arrow still points at the icon
    const left = Math.min(Math.max(center - POPUP_W / 2, 8), window.innerWidth - POPUP_W - 8);
    setPos({ left, top: r.top - 10, arrow: center - left });
  };
  const hide = () => setPos(null);

  // Close on scroll or a tap elsewhere (the popup is fixed, the icon moves).
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("pointerdown", close);
    };
  }, [pos]);

  // Stop taps here from also opening the tree or skipping the story card.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={`Warning: not the real ${name}`}
        aria-expanded={!!pos}
        // Hover is for real mice only; taps toggle (a tap also fakes a hover on phones).
        onPointerEnter={(e) => e.pointerType === "mouse" && show()}
        onPointerLeave={(e) => e.pointerType === "mouse" && hide()}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && show()} // keyboard only
        onBlur={hide}
        onPointerDown={(e) => {
          lastPointer.current = e.pointerType;
          stop(e);
        }}
        onPointerUp={stop}
        onClick={(e) => {
          stop(e);
          if (lastPointer.current === "mouse") return; // hover already handles it
          if (pos) hide();
          else show();
        }}
        className="grid size-5 shrink-0 place-items-center rounded-full text-danger transition-transform hover:scale-110"
      >
        <TriangleAlert className="size-[15px]" strokeWidth={2.2} />
      </button>

      {pos &&
        createPortal(
          <div
            role="tooltip"
            className="fake-pop pointer-events-none fixed z-[60] rounded-2xl bg-graphite p-3 text-[12.5px] leading-snug text-white"
            style={{ left: pos.left, top: pos.top, width: POPUP_W, transform: "translateY(-100%)" }}
          >
            <p className="flex items-center gap-1.5 font-semibold">
              <TriangleAlert className="size-3.5 text-[#ff8a85]" strokeWidth={2.4} /> Not the real {name}
            </p>
            <p className="mt-1 text-white/75">
              This token copies {name}&apos;s name, and often its logo. Scam tokens do this to look valuable.
            </p>
            {real && (
              <p className="mt-1.5 text-white/60">
                Real {name}: <span className="font-mono text-white/85">{real.slice(0, 6)}…{real.slice(-4)}</span>
              </p>
            )}
            {/* arrow */}
            <span className="absolute -bottom-1 size-2.5 rotate-45 bg-graphite" style={{ left: pos.arrow - 5 }} />
          </div>,
          document.body,
        )}
    </>
  );
}
