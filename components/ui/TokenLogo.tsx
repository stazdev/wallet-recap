"use client";

import { useState } from "react";

/**
 * Round token logo from CoinGecko. Falls back to the symbol's first letters on a
 * lime circle when there's no logo or it fails to load. Flat: no shadow, no ring.
 */
export function TokenLogo({ src, symbol, size = 24 }: { src?: string; symbol: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const letters = symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";

  if (!src || failed) {
    return (
      <span
        aria-hidden
        className="grid shrink-0 place-items-center rounded-full bg-lime font-bold text-ink"
        style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.38)) }}
      >
        {letters}
      </span>
    );
  }

  return (
    // Plain <img>: logos come from several CoinGecko hosts and are tiny; no optimisation needed.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="shrink-0 rounded-full bg-white object-cover"
      style={{ width: size, height: size }}
    />
  );
}
