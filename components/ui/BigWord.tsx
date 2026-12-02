"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";

/** Giant faded screen title, like "HOMELY" in the reference. Letters rise in on mount. */
export function BigWord({ children }: { children: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      gsap.fromTo(
        ".big-letter",
        { yPercent: 60, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.9, ease: "expo.out", stagger: 0.04 },
      );
    },
    { scope: ref },
  );

  return (
    <div ref={ref} aria-hidden className="backdrop-word my-4 flex select-none justify-center overflow-hidden text-[23vw] sm:text-[6.2rem]">
      {children.split("").map((ch, i) => (
        <span key={i} className="big-letter inline-block">
          {ch}
        </span>
      ))}
    </div>
  );
}
