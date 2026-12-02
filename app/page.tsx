import { Landing } from "@/components/Landing";

export default function Home() {
  return <Landing demoWallet={process.env.NEXT_PUBLIC_DEMO_WALLET} />;
}
