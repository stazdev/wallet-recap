import { Landing } from "@/components/Landing";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold">Wallet Recap</h1>
        <p className="opacity-70">What you won, what you lost, what died, and a one-tap cleanup.</p>
      </div>
      <Landing demoWallet={process.env.NEXT_PUBLIC_DEMO_WALLET} />
    </main>
  );
}
