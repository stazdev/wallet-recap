import { Suspense } from "react";
import { HealthView } from "@/components/HealthView";

export default function HealthPage({ params }: PageProps<"/health/[address]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      {params.then(({ address }) => (
        <HealthView key={address} address={address} />
      ))}
    </Suspense>
  );
}
