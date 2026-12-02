import { Suspense } from "react";
import { HealthView } from "@/components/HealthView";

export default function HealthPage({ params }: PageProps<"/health/[address]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
      <h1 className="text-2xl font-bold">Wallet health</h1>
      <Suspense fallback={<p>Loading…</p>}>{params.then(({ address }) => <HealthView address={address} />)}</Suspense>
    </main>
  );
}
