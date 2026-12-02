import { Suspense } from "react";
import { RecapView } from "@/components/RecapView";

export default function RecapPage({ params, searchParams }: PageProps<"/recap/[address]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      {Promise.all([params, searchParams]).then(([{ address }, sp]) => (
        <RecapView key={`${address}-${sp.period}`} address={address} period={typeof sp.period === "string" ? sp.period : "week"} />
      ))}
    </Suspense>
  );
}
