"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Share2, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { shortAddress } from "@/lib/address";
import { parseRoute } from "@/lib/route";

/** Deterministic soft gradient "avatar" for a wallet address. */
export function addressGradient(address: string) {
  let h = 0;
  for (const c of address) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `conic-gradient(from ${h}deg, hsl(${h} 70% 82%), hsl(${(h + 70) % 360} 75% 88%), #e4f98c, hsl(${h} 70% 82%))`;
}

export function Header() {
  const { publicKey, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const { screen, address } = parseRoute(usePathname());
  const connected = publicKey?.toBase58();
  const shown = address ?? connected;

  return (
    <header className="flex items-center justify-between pt-[max(env(safe-area-inset-top),16px)] pb-2">
      <button
        onClick={() => (connected ? disconnect() : setVisible(true))}
        className="icon-btn press flex !grid-flow-col items-center gap-2 py-1.5 pl-1.5 pr-4"
        aria-label={connected ? "Disconnect wallet" : "Connect wallet"}
      >
        <span
          className="grid size-10 place-items-center rounded-full"
          style={{ background: shown ? addressGradient(shown) : "rgb(255 255 255 / 0.9)" }}
        >
          {!shown && <Wallet className="size-4 text-ink" strokeWidth={1.8} />}
        </span>
        <span className="text-left leading-tight">
          <span className="block text-[11px] text-ink-faint">{connected ? "Connected" : shown ? "Viewing" : "Not connected"}</span>
          <span className="block text-sm font-medium">{shown ? shortAddress(shown) : "Connect wallet"}</span>
        </span>
      </button>

      {/* Share only exists inside a recap; elsewhere this slot links to the data source. */}
      {screen !== "recap" ? (
        <Link href="https://www.coingecko.com/en/api" target="_blank" className="icon-btn press size-12 text-[10px] font-semibold leading-none" aria-label="Data by CoinGecko API">
          CG
        </Link>
      ) : (
        <button
          className="icon-btn press size-12"
          aria-label="Share"
          onClick={() => document.dispatchEvent(new CustomEvent("recap:share"))}
        >
          <Share2 className="size-[18px]" strokeWidth={1.8} />
        </button>
      )}
    </header>
  );
}
