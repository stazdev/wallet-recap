"use client";

import { useGSAP } from "@gsap/react";
import { useWallet } from "@solana/wallet-adapter-react";
import gsap from "gsap";
import { BrushCleaning, HeartPulse, House, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { parseRoute } from "@/lib/route";

/** Events shared with HealthView so the cleanup tab works on and off the health page. */
export const CLEANUP_SCROLL = "recap:scroll-cleanup";
export const CLEANUP_VISIBLE = "recap:cleanup-visible";

/** Floating bottom dock, like the reference: round frosted buttons, active one dark. */
export function Dock() {
  const router = useRouter();
  const pathname = usePathname();
  const { screen, address: routeAddress } = parseRoute(pathname);
  const { publicKey } = useWallet();
  const address = routeAddress ?? publicKey?.toBase58();
  const ref = useRef<HTMLElement>(null);
  const [cleanupInView, setCleanupInView] = useState(false);

  useGSAP(
    () => {
      gsap.fromTo(
        ".dock-item",
        { y: 40, autoAlpha: 0, scale: 0.6 },
        { y: 0, autoAlpha: 1, scale: 1, stagger: 0.06, duration: 0.9, ease: "back.out(1.7)", delay: 0.3, clearProps: "transform,opacity,visibility" },
      );
    },
    { scope: ref },
  );

  // HealthView reports whether the cleanup section is on screen.
  useEffect(() => {
    const onVisible = (e: Event) => setCleanupInView((e as CustomEvent<boolean>).detail);
    document.addEventListener(CLEANUP_VISIBLE, onVisible);
    return () => document.removeEventListener(CLEANUP_VISIBLE, onVisible);
  }, []);
  const onCleanup = screen === "health" && cleanupInView;

  const openCleanup = () => {
    if (!address) return;
    if (screen === "health") document.dispatchEvent(new CustomEvent(CLEANUP_SCROLL));
    else router.push(`/health/${address}#cleanup`);
  };

  const links = [
    { key: "home", href: "/", icon: House, label: "Home", active: screen === "home", disabled: false },
    { key: "recap", href: address ? `/recap/${address}` : "/", icon: LayoutGrid, label: "Recap", active: screen === "recap", disabled: !address },
    { key: "health", href: address ? `/health/${address}` : "/", icon: HeartPulse, label: "Wallet health", active: screen === "health" && !onCleanup, disabled: !address },
  ];
  const itemClass = (disabled: boolean) => `dock-item icon-btn size-[52px] ${disabled ? "pointer-events-none opacity-40" : ""}`;

  return (
    <nav ref={ref} className="fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[max(env(safe-area-inset-bottom),18px)]" aria-label="Main">
      <div className="glass flex items-center gap-2.5 rounded-full p-2">
        {links.map(({ key, href, icon: Icon, label, active, disabled }) => (
          <Link key={key} href={href} aria-label={label} aria-disabled={disabled} data-active={active} className={itemClass(disabled)}>
            <Icon className="size-5" strokeWidth={1.8} />
          </Link>
        ))}
        <button
          type="button"
          onClick={openCleanup}
          disabled={!address}
          aria-label="Cleanup"
          data-active={onCleanup}
          className={itemClass(!address)}
        >
          <BrushCleaning className="size-5" strokeWidth={1.8} />
        </button>
      </div>
    </nav>
  );
}
