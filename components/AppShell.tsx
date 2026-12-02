"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Suspense, type ReactNode } from "react";
import { Dock } from "./Dock";
import { Header } from "./Header";

gsap.registerPlugin(useGSAP);

/**
 * App column with the wallet header and floating dock.
 * Header and dock read the pathname, which is request-time data on dynamic
 * routes, so they sit in their own Suspense boundaries and never block the page.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col px-4 pb-32">
        <Suspense fallback={<div className="h-[72px]" />}>
          <Header />
        </Suspense>
        {children}
      </div>

      <Suspense fallback={null}>
        <Dock />
      </Suspense>
    </>
  );
}
