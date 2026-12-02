import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { Geist, Geist_Mono } from "next/font/google";
import { WalletProvider } from "@/components/WalletProvider";
import { siteUrl } from "@/lib/share";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Link previews (X, Telegram…) need absolute image URLs.
  metadataBase: new URL(siteUrl()),
  title: "Wallet Recap",
  description: "A weekly, monthly and yearly story of your Solana wallet, plus a one-tap cleanup.",
};

export const viewport: Viewport = {
  themeColor: "#e6e6e3",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body>
        <WalletProvider>
          <AppShell>{children}</AppShell>
        </WalletProvider>
      </body>
    </html>
  );
}
