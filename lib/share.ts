/**
 * One shared description of a share card. The same query string feeds the share image
 * (/api/og) and the share page (/share) that X reads for its link preview.
 */
export interface SharePayload {
  title: string;
  value?: string;
  context?: string;
  period?: string;
  wallet?: string;
  symbol?: string;
  logo?: string;
}

const KEYS: (keyof SharePayload)[] = ["title", "value", "context", "period", "wallet", "symbol", "logo"];

/**
 * Bump when the share image design changes: X and browsers cache images by URL,
 * so the same card would otherwise keep its old picture.
 */
export const SHARE_IMAGE_VERSION = "2";

/** Address of the share image for a card. */
export const shareImagePath = (p: SharePayload) => `/api/og?${shareQuery(p)}&v=${SHARE_IMAGE_VERSION}`;

export function shareQuery(p: SharePayload): string {
  const q = new URLSearchParams();
  for (const k of KEYS) if (p[k]) q.set(k, p[k]!);
  return q.toString();
}

export function readShare(sp: Record<string, string | string[] | undefined>): SharePayload {
  const get = (k: keyof SharePayload) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  return { title: get("title") ?? "My Solana recap", value: get("value"), context: get("context"), period: get("period"), wallet: get("wallet"), symbol: get("symbol"), logo: get("logo") };
}

/** Text for an X post. Plain words, the number first. */
export function shareText(p: SharePayload) {
  // "~+$1,672" reads oddly in a post; say "about +$1,672".
  const what = p.value ? `${p.title}: ${p.value.replace(/^~/, "about ")}` : p.title;
  return `${what}${p.period ? ` (${p.period})` : ""}. My Solana wallet recap, data by CoinGecko`;
}

/** Public address of the site, for absolute URLs in link previews. */
export function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}
