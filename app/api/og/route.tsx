import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

/**
 * Share card PNG for X. Placeholder layout — restyle once the UI reference lands.
 * GET /api/og?title=…&value=…&context=…&period=…
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const title = (p.get("title") ?? "My Solana recap").slice(0, 80);
  const value = (p.get("value") ?? "").slice(0, 40);
  const context = (p.get("context") ?? "").slice(0, 120);
  const period = (p.get("period") ?? "").slice(0, 30);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "#0b0b10",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, opacity: 0.7 }}>Wallet Recap · {period}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 44, opacity: 0.85 }}>{title}</div>
          <div style={{ fontSize: 120, fontWeight: 800 }}>{value}</div>
          <div style={{ fontSize: 32, opacity: 0.7 }}>{context}</div>
        </div>
        <div style={{ display: "flex", fontSize: 22, opacity: 0.6 }}>Data by CoinGecko API</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
