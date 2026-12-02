"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";

/**
 * Animates the first number inside an already-formatted string
 * ("~+$49,186" or "1376 trades"), keeping prefix, suffix and separators.
 */
export function CountUp({ value, className, duration = 1.4 }: { value: string; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      const m = value.match(/^(.*?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
      if (!el || !m) return;
      const [, pre, numText, post] = m;
      const target = parseFloat(numText.replace(/,/g, ""));
      const decimals = numText.includes(".") ? numText.split(".")[1].length : 0;
      const commas = numText.includes(",");
      const fmt = (n: number) =>
        commas
          ? n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
          : n.toFixed(decimals);
      const state = { n: 0 };
      gsap.to(state, {
        n: target,
        duration,
        ease: "power3.out",
        onUpdate: () => {
          el.textContent = `${pre}${fmt(state.n)}${post}`;
        },
      });
    },
    { dependencies: [value] },
  );

  return (
    <span ref={ref} className={`tabular-nums ${className ?? ""}`}>
      {value}
    </span>
  );
}
