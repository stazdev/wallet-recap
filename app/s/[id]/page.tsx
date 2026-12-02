import type { Metadata } from "next";
import { Suspense } from "react";
import { SharePreview, shareMetadata } from "@/components/SharePreview";
import { loadShare } from "@/lib/shareStore";

/** Short share link: /s/<id>. The card itself is stored in Upstash (lib/shareStore). */
export async function generateMetadata({ params }: PageProps<"/s/[id]">): Promise<Metadata> {
  const { id } = await params;
  return shareMetadata(await loadShare(id));
}

export default function ShortSharePage({ params }: PageProps<"/s/[id]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      {params.then(async ({ id }) => (
        <SharePreview card={await loadShare(id)} />
      ))}
    </Suspense>
  );
}
