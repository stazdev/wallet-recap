import type { Metadata } from "next";
import { Suspense } from "react";
import { SharePreview, shareMetadata } from "@/components/SharePreview";
import { readShare } from "@/lib/share";

/**
 * Long share link (/share?title=…): the fallback when a short link can't be made,
 * and still valid for links shared before short links existed.
 */
export async function generateMetadata({ searchParams }: PageProps<"/share">): Promise<Metadata> {
  return shareMetadata(readShare(await searchParams));
}

export default function SharePage({ searchParams }: PageProps<"/share">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      {searchParams.then((sp) => (
        <SharePreview card={readShare(sp)} />
      ))}
    </Suspense>
  );
}
