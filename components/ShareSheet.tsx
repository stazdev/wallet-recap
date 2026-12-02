"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Check, Download, Link2, Share, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { shareImagePath, shareQuery, shareText, type SharePayload } from "@/lib/share";

/** X's logo, drawn flat (lucide has no X mark). */
function XMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.78L17.75 3Zm-1.08 16.17h1.7L7.4 4.74H5.58l11.09 14.43Z" />
    </svg>
  );
}

/**
 * Share sheet: preview of the card image, Post on X, the phone's share menu (where
 * available), Copy link and Save image. The link opens /share, whose preview tags
 * make X and chat apps show the image.
 */
export function ShareSheet({ card, onClose }: { card: SharePayload; onClose: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  const q = shareQuery(card);
  const { longLink, image } = useMemo(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return { longLink: `${origin}/share?${q}`, image: shareImagePath(card) };
  }, [q, card]);
  const text = shareText(card);

  // Short link (/s/<id>) saved on the server; falls back to the long /share?… link.
  const [shortLink, setShortLink] = useState<string | null>(null);
  const [linkReady, setLinkReady] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(card) })
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { path?: string } | null) => alive && res?.path && setShortLink(`${window.location.origin}${res.path}`))
      .catch(() => {})
      .finally(() => alive && setLinkReady(true));
    return () => {
      alive = false;
    };
  }, [card]);
  const link = shortLink ?? longLink;

  useGSAP(() => gsap.fromTo(sheet.current, { yPercent: 100 }, { yPercent: 0, duration: 0.6, ease: "expo.out" }), { scope: sheet });

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    gsap.to(sheet.current, { yPercent: 100, duration: 0.35, ease: "power3.in", onComplete: onClose });
  };

  useEffect(() => {
    // Feature check after mount (navigator isn't available during server render).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // `via` makes X append "via @coingecko_api" itself; a typed mention got dropped from posts.
  const postOnX = () =>
    window.open(
      `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}&via=coingecko_api`,
      "_blank",
      "noopener,noreferrer",
    );

  const nativeShare = async () => {
    try {
      await navigator.share({ title: "My Wallet Recap", text, url: link });
    } catch {
      /* cancelled */
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };

  const btn = "press flex h-14 items-center justify-center gap-2 rounded-full text-[15px] font-medium";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(220_220_215/0.55)] backdrop-blur-sm" onClick={close} role="dialog" aria-modal aria-label="Share">
      <div ref={sheet} onClick={(e) => e.stopPropagation()} className="w-full max-w-[440px] rounded-t-[var(--r-card)] bg-[#f4f4f1] px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[22px] font-semibold tracking-tight">Share this card</h2>
          <button onClick={close} className="icon-btn press size-10" aria-label="Close">
            <X className="size-5" strokeWidth={1.8} />
          </button>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt={card.value ? `${card.title}: ${card.value}` : card.title} width={1200} height={630} className="aspect-[1200/630] w-full rounded-[20px] bg-white/60" />

        {/* Full address (with https://) so a link copied from this text works anywhere. */}
        <p className="mt-3 select-all truncate text-center font-mono text-xs text-ink-soft">{linkReady ? link : "Making your link…"}</p>

        <div className="mt-3 flex flex-col gap-2.5">
          <button onClick={postOnX} disabled={!linkReady} className={`btn-dark ${btn}`}>
            <XMark className="size-[18px]" /> Post on X
          </button>
          {canNativeShare && (
            <button onClick={nativeShare} disabled={!linkReady} className={`glass ${btn} disabled:opacity-40`}>
              <Share className="size-[18px]" strokeWidth={1.8} /> Share…
            </button>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button onClick={copy} disabled={!linkReady} className={`glass ${btn} disabled:opacity-40`}>
              {copied ? <Check className="size-[18px] text-gain" strokeWidth={2.4} /> : <Link2 className="size-[18px]" strokeWidth={1.8} />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <a href={image} download="wallet-recap.png" className={`glass ${btn}`}>
              <Download className="size-[18px]" strokeWidth={1.8} /> Save image
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
