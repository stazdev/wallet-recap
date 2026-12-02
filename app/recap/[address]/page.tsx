import { Suspense } from "react";
import { RecapView } from "@/components/RecapView";

export default function RecapPage({ params, searchParams }: PageProps<"/recap/[address]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <Suspense fallback={<p>Loading…</p>}>
        {Promise.all([params, searchParams]).then(([{ address }, sp]) => (
          <RecapView address={address} period={typeof sp.period === "string" ? sp.period : "week"} />
        ))}
      </Suspense>
    </main>
  );
}
