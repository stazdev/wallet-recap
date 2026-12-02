import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { readShare, shareQuery } from "@/lib/share";

/**
 * The link people share. X, WhatsApp, Telegram etc. read these tags and show the
 * share image as a large preview; visitors see the card and an invite to try it.
 */
export async function generateMetadata({ searchParams }: PageProps<"/share">): Promise<Metadata> {
  const card = readShare(await searchParams);
  const image = `/api/og?${shareQuery(card)}`;
  const title = card.value ? `${card.title}: ${card.value}` : card.title;
  const description = card.context ?? "A weekly, monthly and yearly story of a Solana wallet.";
  return {
    title: `${title} · Wallet Recap`,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }], type: "website" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function SharePage({ searchParams }: PageProps<"/share">) {
  return (
    <main className="flex flex-1 flex-col justify-center gap-5 py-6">
      <Suspense fallback={<div className="aspect-[1200/630] w-full rounded-[var(--r-tile)] bg-white/50" />}>
        {searchParams.then((sp) => {
          const card = readShare(sp);
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/og?${shareQuery(card)}`}
              alt={card.value ? `${card.title}: ${card.value}` : card.title}
              width={1200}
              height={630}
              className="w-full rounded-[var(--r-tile)]"
            />
          );
        })}
      </Suspense>
      <div className="glass-strong rounded-[var(--r-card)] p-6">
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight">How did your wallet do?</h1>
        <p className="mt-2 text-ink-soft">
          Paste any Solana address and get your week, your month or your 2026 Wrapped, plus a one-tap cleanup.
        </p>
        <Link href="/" className="btn-dark mt-5 flex h-14 items-center justify-center text-[15px] font-medium">
          See my recap
        </Link>
      </div>
    </main>
  );
}
