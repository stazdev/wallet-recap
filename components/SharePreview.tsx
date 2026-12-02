import type { Metadata } from "next";
import Link from "next/link";
import { shareQuery, type SharePayload } from "@/lib/share";

/** Link-preview tags for a shared card (X, Telegram, WhatsApp…). */
export function shareMetadata(card: SharePayload | null): Metadata {
  if (!card) return { title: "Wallet Recap", description: "A weekly, monthly and yearly story of a Solana wallet." };
  const image = `/api/og?${shareQuery(card)}`;
  const title = card.value ? `${card.title}: ${card.value.replace(/^~/, "about ")}` : card.title;
  const description = card.context ?? "A weekly, monthly and yearly story of a Solana wallet.";
  return {
    title: `${title} · Wallet Recap`,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }], type: "website", siteName: "Wallet Recap" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** What a visitor sees on a shared link: the card, then an invite to try it. */
export function SharePreview({ card }: { card: SharePayload | null }) {
  return (
    <main className="flex flex-1 flex-col justify-center gap-5 py-6">
      {card ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/og?${shareQuery(card)}`}
          alt={card.value ? `${card.title}: ${card.value}` : card.title}
          width={1200}
          height={630}
          className="w-full rounded-[var(--r-tile)]"
        />
      ) : (
        <p className="glass rounded-[var(--r-tile)] p-5 text-ink-soft">This share link has expired or doesn&apos;t exist.</p>
      )}
      <div className="glass-strong rounded-[var(--r-card)] p-6">
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight">How did your wallet do?</h1>
        <p className="mt-2 text-ink-soft">Paste any Solana address and get your week, your month or your 2026 Wrapped, plus a one-tap cleanup.</p>
        <Link href="/" className="btn-dark mt-5 flex h-14 items-center justify-center text-[15px] font-medium">
          See my recap
        </Link>
      </div>
    </main>
  );
}
