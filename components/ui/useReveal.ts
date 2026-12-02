"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import type { RefObject } from "react";

/** Staggered frosted entrance for every `.reveal` inside `scope`. Re-runs when `deps` change. */
export function useReveal(scope: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useGSAP(
    () => {
      const items = gsap.utils.toArray<HTMLElement>(".reveal");
      if (!items.length) return;
      gsap.fromTo(
        items,
        { y: 28, opacity: 0, scale: 0.96, filter: "blur(10px)" },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          filter: "blur(0px)",
          duration: 0.9,
          ease: "expo.out",
          stagger: 0.07,
          clearProps: "filter,transform",
        },
      );
    },
    { scope, dependencies: deps },
  );
}
