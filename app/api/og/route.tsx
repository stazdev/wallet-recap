import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

/**
 * Share card PNG (1200×630, the size X uses for large link previews), in the app's
 * flat theme: soft gray, one lime tile, big green/red number, no shadows.
 *
 * GET /api/og?title=&value=&context=&period=&wallet=&symbol=&logo=
 */

const BG = "#ecece8";
const INK = "#1d1d1b";
const SOFT = "#5c5c58";
const LIME = "#e4f98c";
const GRAPHITE = "#2a2a28";
const GAIN = "#3f8f3a";
const LOSS = "#d9534f";

// Geist (the app's font) as TTF; the image renderer can't read woff2. Loaded once per
// server instance; if it fails, the default font is used rather than breaking the image.
const geist = (weight: 500 | 700) =>
  fetch(`https://fonts.googleapis.com/css2?family=Geist:wght@${weight}`)
    .then((r) => r.text())
    .then((css) => css.match(/src: url\((.+?\.ttf)\)/)?.[1])
    .then((url) => (url ? fetch(url).then((r) => r.arrayBuffer()) : null))
    .catch(() => null);
const fontsPromise = Promise.all([geist(500), geist(700)]);

const clip = (s: string | null, n: number) => (s ?? "").slice(0, n);

function tone(value: string) {
  if (/(^|\s)~?\+/.test(value)) return GAIN;
  if (/(^|\s)~?-/.test(value)) return LOSS;
  return INK;
}

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const title = clip(p.get("title"), 60) || "My Solana recap";
  const value = clip(p.get("value"), 28);
  const context = clip(p.get("context"), 150);
  const period = clip(p.get("period"), 24);
  const wallet = clip(p.get("wallet"), 16);
  const symbol = clip(p.get("symbol"), 16);
  const logo = p.get("logo");
  const safeLogo = logo && /^https:\/\/(coin-images\.coingecko\.com|assets\.geckoterminal\.com)\//.test(logo) ? logo : null;

  const [regular, bold] = await fontsPromise;
  const fonts = [
    ...(regular ? [{ name: "Geist", data: regular, weight: 500 as const, style: "normal" as const }] : []),
    ...(bold ? [{ name: "Geist", data: bold, weight: 700 as const, style: "normal" as const }] : []),
  ];
  // "~+$1,669" looks odd this big: show "+$1,669" with a small "about" label instead.
  const estimate = value.startsWith("~");
  const shown = estimate ? value.slice(1) : value;
  const valueSize = shown.length > 14 ? 92 : shown.length > 9 ? 116 : 136;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: BG, padding: 56, fontFamily: "Geist", color: INK }}>
        {/* left: the story */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingRight: 48 }}>
          <div style={{ display: "flex", gap: 12 }}>
            {period && <div style={{ display: "flex", background: "white", borderRadius: 999, padding: "10px 22px", fontSize: 24, fontWeight: 500 }}>{period}</div>}
            {wallet && <div style={{ display: "flex", background: "rgba(255,255,255,0.6)", borderRadius: 999, padding: "10px 22px", fontSize: 24, color: SOFT }}>{wallet}</div>}
          </div>

          {/* Bottom-left stays clear: X lays its own caption over that corner. */}
          <div style={{ display: "flex", flexDirection: "column", marginTop: 64 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ display: "flex", fontSize: 40, fontWeight: 500, color: SOFT }}>{title}</div>
              {estimate && (
                <div style={{ display: "flex", fontSize: 22, fontWeight: 500, color: SOFT, background: "rgba(255,255,255,0.7)", borderRadius: 999, padding: "6px 14px" }}>about</div>
              )}
            </div>
            {shown && (
              <div style={{ display: "flex", fontSize: valueSize, fontWeight: 700, letterSpacing: -4, lineHeight: 1, marginTop: 14, color: tone(value) }}>{shown}</div>
            )}
            {context && <div style={{ display: "flex", fontSize: 28, lineHeight: 1.3, marginTop: 22, maxWidth: 660 }}>{context}</div>}
          </div>
        </div>

        {/* right: lime tile with the coin, or flat bars */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            width: 360,
            borderRadius: 40,
            background: LIME,
            padding: "56px 28px 36px",
          }}
        >
          <div style={{ display: "flex", height: 1 }} />
          {safeLogo ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={safeLogo} width={190} height={190} style={{ borderRadius: 999, background: "white" }} alt="" />
              {symbol && <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>{symbol}</div>}
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 16, height: 260 }}>
              {[110, 170, 130, 240, 190].map((h, i) => (
                <div key={i} style={{ display: "flex", width: 42, height: h, borderRadius: 21, background: i === 3 ? GRAPHITE : i % 2 ? "white" : "rgba(255,255,255,0.65)" }} />
              ))}
            </div>
          )}

          {/* Branding and the required CoinGecko credit, clear of X's caption */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 28, fontWeight: 700 }}>
              <div style={{ display: "flex", width: 26, height: 26, borderRadius: 8, background: GRAPHITE }} />
              Wallet Recap
            </div>
            <div style={{ display: "flex", fontSize: 20, color: SOFT }}>Data by CoinGecko API</div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fonts.length ? fonts : undefined,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable" },
    },
  );
}
