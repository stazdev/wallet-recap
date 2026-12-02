"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ArrowRight, CalendarDays, CalendarRange, ChevronRight, ClipboardPaste, Gift, Sparkles, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { isSolanaAddress } from "@/lib/address";
import type { Period } from "@/lib/types";
import { Attribution } from "./Attribution";
import { BigWord } from "./ui/BigWord";
import { Toggle } from "./ui/Toggle";
import { useReveal } from "./ui/useReveal";

const PERIODS: { id: Period; label: string; sub: string; icon: typeof Gift }[] = [
  { id: "year", label: "2026 Wrapped", sub: "Your whole year", icon: Gift },
  { id: "week", label: "This week", sub: "Last 7 days", icon: CalendarDays },
  { id: "month", label: "This month", sub: "Last 30 days", icon: CalendarRange },
];

export function Landing({ demoWallet }: { demoWallet?: string }) {
  const router = useRouter();
  const { publicKey, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const [typed, setTyped] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("year"); // Wrapped is the headline in December
  const [leaving, setLeaving] = useState(false);
  const root = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // Connected wallet fills the field until the user types something else.
  const address = (typed ?? publicKey?.toBase58() ?? "").trim();
  const valid = isSolanaAddress(address);
  const showError = address.length > 0 && !valid;

  useReveal(root);

  const go = (a: string) => {
    setLeaving(true);
    router.push(`/recap/${a}?period=${period}`);
  };

  const paste = async () => {
    try {
      setTyped((await navigator.clipboard.readText()).trim());
    } catch {
      input.current?.focus();
    }
  };

  return (
    <main ref={root} className="flex flex-1 flex-col">
      <BigWord>RECAP</BigWord>

      <div className="reveal mb-3 flex items-center gap-2 pl-1">
        <span className="text-xs text-ink-soft">Your Solana wallet, as a story</span>
        <span className="flex -space-x-1.5">
          {["#e4f98c", "#f2d9b8", "#d6dcef"].map((c) => (
            <span key={c} className="size-5 rounded-full border-2 border-white/80" style={{ background: c }} />
          ))}
        </span>
      </div>

      {/* "Preset" pill */}
      <button
        onClick={() => {
          setPeriod("year");
          input.current?.focus();
        }}
        className="reveal glass press mb-3 flex items-center gap-3 rounded-full p-2 pr-5 text-left"
      >
        <span className="icon-chip">
          <Sparkles className="size-[18px]" strokeWidth={1.8} />
        </span>
        <span className="flex-1 leading-tight">
          <span className="block text-[11px] text-ink-faint">Dec 2026 · ready now</span>
          <span className="block text-[15px] font-medium">2026 Wrapped is here</span>
        </span>
        <ChevronRight className="size-5 text-ink-soft" strokeWidth={1.8} />
      </button>

      {/* Address input */}
      <label className={`reveal glass-strong mb-3 flex items-center gap-2 rounded-full p-2 pl-5 ${showError ? "ring-2 ring-danger/40" : ""}`}>
        <input
          ref={input}
          value={address}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && valid && go(address)}
          placeholder="Paste a Solana wallet address"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-faint"
        />
        <button type="button" onClick={paste} className="icon-chip press shrink-0" aria-label="Paste address">
          <ClipboardPaste className="size-[18px]" strokeWidth={1.8} />
        </button>
      </label>
      {showError && <p className="reveal -mt-1 mb-3 pl-5 text-xs text-danger">That doesn&apos;t look like a Solana address.</p>}

      {/* Up here, not at the bottom: on phones the dock covers the bottom of the first screen */}
      {demoWallet && !showError && (
        <button onClick={() => go(demoWallet)} className="reveal -mt-1 mb-3 self-start pl-5 text-sm text-ink-soft">
          No wallet handy? <span className="font-medium text-ink underline underline-offset-4">Try a demo wallet</span>
        </button>
      )}

      {/* Period tiles + wallet tile, 2×2 like the reference */}
      <div className="grid grid-cols-2 gap-3">
        {PERIODS.map((p) => (
          <Tile
            key={p.id}
            active={period === p.id}
            onClick={() => setPeriod(p.id)}
            icon={<p.icon className="size-[18px]" strokeWidth={1.8} />}
            title={p.label}
            sub={p.sub}
            right={<span className={`size-3 rounded-full transition ${period === p.id ? "bg-graphite" : "bg-white/80"}`} />}
          />
        ))}
        <Tile
          active={false}
          onClick={() => (publicKey ? disconnect() : setVisible(true))}
          icon={<Wallet className="size-[18px]" strokeWidth={1.8} />}
          title="Wallet"
          sub={publicKey ? "Connected" : "Phantom, Solflare, Backpack"}
          right={<Toggle checked={!!publicKey} label="Connect wallet" onChange={() => (publicKey ? disconnect() : setVisible(true))} />}
        />
      </div>

      <button
        disabled={!valid || leaving}
        onClick={() => go(address)}
        className="reveal btn-dark mt-4 flex h-14 items-center justify-between pl-6 pr-2 text-[15px] font-medium"
      >
        {leaving ? "Opening your recap…" : "Show my recap"}
        <span className="grid size-10 place-items-center rounded-full bg-lime text-ink">
          <ArrowRight className="size-[18px]" strokeWidth={2} />
        </span>
      </button>

      <div className="reveal mt-4 flex justify-end px-2">
        <Attribution />
      </div>
    </main>
  );
}

function Tile({
  active,
  onClick,
  icon,
  title,
  sub,
  right,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  title: string;
  sub: string;
  right: ReactNode;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={active}
      onClick={onClick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onClick()}
      className={`reveal tile press flex h-[150px] cursor-pointer flex-col justify-between p-4 text-left transition-colors duration-500 ${
        active ? "tile-lime" : "glass"
      }`}
    >
      <div className="flex items-start justify-between">
        <span className="icon-chip">{icon}</span>
        {right}
      </div>
      <div className="leading-tight">
        <div className="text-[17px] font-medium">{title}</div>
        <div className="mt-1 text-[13px] text-ink-soft">{sub}</div>
      </div>
    </div>
  );
}
