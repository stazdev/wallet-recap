# Wallet Recap

> A weekly, monthly and yearly story of your Solana wallet: what you won, what you lost, what died, and a one-tap cleanup to start the next period fresh.

Built for the **Long Tail hackathon (Superteam Earn × CoinGecko API)**, **Analytics** track.

| | |
|---|---|
| **Live app** | https://wallet-recap.vercel.app |
| **Demo video** | _TODO: link (under 3 minutes)_ |
| **Demo wallet** | `DLw4jXF2bdjJ7y3da8W64NhddYSx2SZmB4xtEwwQzBtQ` |
| **Data** | [CoinGecko API](https://www.coingecko.com/en/api) |

---

## Contents

1. [What it does](#what-it-does)
2. [Screenshots](#screenshots)
3. [Project status](#project-status)
4. [How it works](#how-it-works)
5. [Design](#design)
6. [How CoinGecko API is used](#how-coingecko-api-is-used)
7. [How Solana is used](#how-solana-is-used)
8. [How each number is calculated](#how-each-number-is-calculated)
9. [Token health rules](#token-health-rules)
10. [Cleanup and safety](#cleanup-and-safety)
11. [Tech stack](#tech-stack)
12. [Project structure](#project-structure)
13. [Getting started](#getting-started)
14. [Environment variables](#environment-variables)
15. [API routes](#api-routes)
16. [Caching and API budget](#caching-and-api-budget)
17. [Things we learned about the API](#things-we-learned-about-the-api)
18. [Testing](#testing)
19. [Deploying](#deploying)
20. [Roadmap](#roadmap)
21. [Attribution](#attribution)

---

## What it does

Most Solana users have no idea whether they won or lost this year, and many have SOL stuck in old token accounts for tokens that are now worthless. Wallet Recap answers both in plain English.

1. **Paste a wallet address or connect a wallet** (Phantom, Solflare, Backpack).
2. **Pick a period:** This week, This month, or 2026 Wrapped.
3. **Swipe through a story** of 5–10 cards: your net result, best move, worst move, biggest miss, the token graveyard and your trader type.
4. **See your wallet's health:** every token sorted into Keep, Sweep, Dead, Empty or Can't touch, plus how much SOL is locked in old accounts.
5. **Clean up in one tap** (connected wallet only): close empty accounts, burn dead tokens and get the rent back. You see every action before signing.
6. **Share a card** to X.

It's built for a **casual user, not a pro trader**. The test for every screen: could someone new to crypto read it without help? So it says "made" and "lost", not "realized PnL", and every number comes with context ("+$120, that's +34%").

---

## Screenshots

Taken on a phone-sized screen with the demo wallet (`DLw4…zBtQ`).

| Home | Weekly recap | Coins you traded | Coin tree |
|---|---|---|---|
| <img src="screenshots/home.png" width="200" alt="Home screen: paste a wallet or try the demo, pick Wrapped, week or month"> | <img src="screenshots/weekly.png" width="200" alt="Weekly recap card: your week in one number"> | <img src="screenshots/coins.png" width="200" alt="Coins you traded card with a branching coin chart"> | <img src="screenshots/coin-tree.png" width="200" alt="Full coin tree with buy and sell branches per coin"> |

| Best trade | Trader type | Wrapped summary | Wallet health |
|---|---|---|---|
| <img src="screenshots/best-trade.png" width="200" alt="Best trade of the year card"> | <img src="screenshots/trader-type.png" width="200" alt="Trader type card: The Swing Trader"> | <img src="screenshots/wrapped-summary.png" width="200" alt="Wrapped summary with net result, trades, tokens and volume"> | <img src="screenshots/health.png" width="200" alt="Wallet health: keep, dead, empty and sweep buckets with SOL to get back"> |

**Share image** (made by `/api/og`, shown when a recap link is posted on X or WhatsApp):

<img src="screenshots/share-image.png" width="600" alt="Share image: Your trader type, The Swing Trader, Data by CoinGecko API">

---

## Project status

| Area | Status |
|---|---|
| CoinGecko wallet endpoints on Solana (PnL, trades, balances) | ✅ Verified with real calls, fixtures saved |
| CoinGecko client (cache, retries, concurrency limit) | ✅ Done, tested live |
| Weekly recap | ✅ Net result (sells + holdings), what changed, coins you traded, best/worst move, already-dead coins with cleanup button, quiet-week card |
| Monthly recap | ✅ Weekly cards over 30 days, plus activity vs last month and most traded coin |
| 2026 Wrapped | ✅ Year in numbers, net result, coins, best/worst trade, biggest miss, diamond hands, graveyard, locked SOL with cleanup button, trader type |
| Wallet health classification | ✅ Rules working on real wallets |
| Cleanup transactions (close, burn + close) | ✅ Sign-and-send flow in the app; cleanup code tested end to end on devnet (`npm run test:cleanup`); not yet tried on a mainnet junk wallet |
| Dust sweep via Jupiter | ✅ "Sell and close" for small sellable coins: quote, simulate, sign, sell, then close. Sale path simulated on mainnet; not yet run with a real signature |
| Share card | ✅ Flat-theme image, share page with X/Telegram link previews, share sheet (Post on X, copy link, save image) |
| UI | ✅ Flat frosted theme with GSAP motion on landing, story, summary and health |

---

## How it works

```
Landing ──► Period picker ──► Loading ──► Story cards ──► Summary
   │            Week / Month / Wrapped      (real steps)       │
   │                                                           ▼
   └──────────── connect wallet ─────────────────────► Wallet health
                                                              │
                                                              ▼
                                         Cleanup preview ──► Sign ──► Receipt
```

- **Server side** (Next.js route handlers) talks to CoinGecko, so the API key never reaches the browser.
- **Browser side** builds and signs cleanup transactions with the connected wallet, so the server never touches funds.

---

## How CoinGecko API is used

CoinGecko is the source for every price, trade, profit/loss figure and token health signal in the app.

| Endpoint | What it powers | Status |
|---|---|---|
| `GET /onchain/wallets/{address}/pnl?networks=solana` | All-time profit/loss per token, average buy price (cost basis), wallet totals | ✅ Verified |
| `GET /onchain/networks/solana/wallets/{address}/trades` | Every trade in a period, fetched in 30-day windows | ✅ Verified |
| `GET /onchain/wallets/{address}/balances?networks=solana` | Current holdings with price, value, 24h change and liquidity | ✅ Verified |
| `GET /onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Logo, price, liquidity and main pool for 30 coins per call: logos, biggest miss, graveyard, dead coins, token health | ✅ Verified |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/day` | Daily prices for "what changed" and the holdings part of the net result | ✅ Verified |
| `GET /onchain/networks/solana/tokens/{address}/info` | GT Score, mint and freeze authority, holder count | Planned |
| `GET /simple/price?ids=solana` | SOL price and fiat display | Planned |

Base URL: `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`.

All calls go through [`lib/coingecko.ts`](lib/coingecko.ts), which is server-only.

---

## How Solana is used

| What | How |
|---|---|
| Wallet connect | `@solana/wallet-adapter-react`: Phantom and Solflare adapters, plus Backpack and any other Wallet Standard wallet detected automatically |
| Reading token accounts | `getParsedTokenAccountsByOwner` for both SPL Token and Token-2022, including frozen state and withheld transfer fees ([`lib/solana/accounts.ts`](lib/solana/accounts.ts)) |
| Closing empty accounts | `closeAccount`; the SOL locked in the account (its rent deposit) goes back to the owner. The app reads each account's actual balance: about 0.0015 SOL for accounts opened today, about 0.002 SOL for older ones |
| Removing dead tokens | `burnChecked` for the full balance, then `closeAccount`, in the **same** transaction |
| Transactions | Versioned (v0) transactions with a compute budget, about 10 accounts per transaction, simulated before signing, sent one by one ([`lib/solana/cleanup.ts`](lib/solana/cleanup.ts)) |
| Dust sweep | Jupiter Swap API (`/quote` → `/swap`, 3% max slippage) sells small coins for SOL, one swap per transaction, each simulated before the wallet signs. A second prompt then closes the emptied accounts ([`lib/solana/jupiter.ts`](lib/solana/jupiter.ts)) |

---

## How each number is calculated

| Number | Calculation | Code |
|---|---|---|
| **Week / month net result** | What you made or lost on sells (vs what you paid) **plus** how the coins you still hold moved in price over the period. Plain "sold minus bought" would count every buy as a loss. Shown with `~` because it's an estimate. | [`lib/recap/weekly.ts`](lib/recap/weekly.ts) |
| **What changed** | Your biggest holdings' price change over the period, from daily candles of each coin's main pool | `holdingMoves()` in [`lib/recap/insights.ts`](lib/recap/insights.ts) |
| **Activity vs last month** | Trades and coins in the last 30 days vs the 30 days before (that earlier window is cached) | [`lib/recap/weekly.ts`](lib/recap/weekly.ts) |
| **Most traded coin** | The coin with the most USD traded in the month, and its share of all your volume | `coinActivity()` |
| **Already dead / graveyard** | Coins you traded in the period that now have no price or under $1,000 of liquidity. Well-known coins never count. | `deadCoins()` |
| **Best / worst move** | For each token sold in the period: sell value − (average buy price × amount sold), counting only the share of sold tokens you actually bought. Average buy price comes from the PnL endpoint. | `movesInPeriod()` in [`lib/recap/shared.ts`](lib/recap/shared.ts) |
| **Year net result** | Realized + unrealized profit/loss totals from the PnL endpoint | [`lib/recap/yearly.ts`](lib/recap/yearly.ts) |
| **Coins you traded** | Per coin in the period: number of buys and sells, and USD volume; top 8 by volume | `coinActivity()` in [`lib/recap/shared.ts`](lib/recap/shared.ts) |
| **Year in numbers** | Trade count, distinct tokens, total buy + sell volume for 2026 | `totals()` |
| **Trader type** | First matching rule below, otherwise "The Explorer" | [`lib/recap/traderType.ts`](lib/recap/traderType.ts) |
| **Biggest miss** | For coins you sold this year: (current price − average sell price) × amount sold; largest wins. Needs 1.25× or more and $10k+ liquidity so a thin, spiky price can't fake it. | `biggestMiss()` |
| **Diamond hands** | A coin you still hold, bought 90+ days ago (or before 2026), that's up at least 10% and $5 | `diamondHands()` |
| **Locked SOL** | Sum of lamports held in Empty and Dead token accounts: what cleanup can recover now. Sweep coins (under $1 but sellable) are reported separately with a "sell first" hint, since burning them would throw away value. | `summarize()` in [`lib/classify.ts`](lib/classify.ts) |

**Tokens with no known cost** (airdrops, transfers in, tokens you created) are left out of best and worst move. Otherwise a free token would always look like your best trade.

### Trader types

| Label | Rule |
|---|---|
| The Collector | Touched 50+ tokens and sells fewer than a quarter as often as buys |
| Paper Hands | Median hold under 24 hours and has a "biggest miss" |
| Diamond Hands | More than half of current value (at least $100) is in tokens held 6+ months |
| The Sniper | More than 30% of buys within hours of a token's launch (needs pool launch times, not fetched yet) |
| The Steady One | Under 30 trades, mostly SOL, stablecoins and blue chips |
| The Degen | 50+ coins, under 10% of volume in well-known coins |
| The Day Trader | Typical hold under a day, 50+ trades |
| The Swing Trader | Typical hold between a day and 60 days, 30+ trades |
| The Explorer | Fallback |

"Typical hold" pairs each sell with the oldest earlier buy of the same coin and takes the median.

---

## Token health rules

Every token account in the wallet is sorted into one bucket. Thresholds are starting points and will be tuned with real data ([`lib/classify.ts`](lib/classify.ts)).

| Bucket | Rule | Action |
|---|---|---|
| ⚠️ **Can't touch** | Frozen account, or Token-2022 with withheld fees | Shown, never touched |
| ♻️ **Empty** | Balance is 0 | Close account, get rent back |
| 💰 **Keep** | On the protected list, or worth $1 or more | Nothing |
| 🪦 **Dead** | No price, **or** liquidity under $1,000, **or** no trades in 30+ days | Burn, then close |
| 🧹 **Sweep** | Worth under $1, liquidity $5,000+, traded in the last 7 days | Opt-in "Sell and close": sold for SOL through Jupiter, then the empty account is closed |

**Protected list** (never burned, never pre-selected): SOL/wSOL, USDC, USDT, JitoSOL, mSOL, bSOL. Large-cap tokens and tokenized stocks will be added.

Each token gets a **plain-English reason**, for example:
- "No one has traded this in 41 days."
- "Less than $300 of liquidity, so you can't really sell it."
- "The issuer froze this account, so we're leaving it alone."

---

## Cleanup and safety

These rules are not optional:

1. **The preview lists every action.** Nothing in Keep is ever selected.
2. **Burning needs an explicit "I understand this can't be undone" checkbox.**
3. **Balances are re-fetched right before building transactions.** Any account that changed since the preview is dropped and the reason is shown.
4. **An account with tokens in it is never closed** unless those tokens are burned in the same transaction.
5. **Every transaction is simulated before you're asked to sign.** Failures are shown in plain words ("Not enough SOL to pay the network fee").
6. **Transactions are sent one at a time** with progress ("3 of 5 done"), and one failure doesn't stop the rest.
7. **Tested on devnet first, then on a mainnet wallet holding only junk.**

---

## Design

Flat and soft: a warm-gray background, frosted tiles with large rounded corners, one lime accent and dark pill buttons. **No drop shadows anywhere.**

- **Big title:** a giant faded word at the top of the home and health screens ("RECAP", "HEALTH"), letters rising in on load.
- **Motion (GSAP):** staggered entrances, numbers that count up, story cards that slide in with a light sweep, a progress bar that auto-advances (hold to pause, swipe or tap to move), a dock that pops in.
- **Dock:** Home, Recap and Health.
- **Coins you traded:** an animated hub-and-spoke infographic. Your wallet is the hub; a curved line draws out to each of your top 8 coins for the period. Tap it (or **See all**) to open the full tree: every coin traded in the period, each branching into **Bought** and **Sold** with counts and amounts, filterable by All / Bought / Sold. Branches draw in as you scroll.
- **Tokens:** colours, radii and surfaces live in `app/globals.css` (`.glass`, `.glass-strong`, `.tile-lime`, `.icon-btn`, `.btn-dark`).
- Respects reduced motion.

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 16 (App Router, Cache Components) + TypeScript | Server routes keep the CoinGecko key off the client |
| Styling | Tailwind CSS 4 | Design tokens and frosted glass utilities in `app/globals.css` |
| Motion | GSAP (`@gsap/react`) | Page, card and number animations |
| Icons | lucide-react | |
| Wallet | `@solana/wallet-adapter-react` | Phantom, Solflare, Backpack |
| Solana | `@solana/web3.js` 1.x + `@solana/spl-token` | Close, burn, Token-2022 |
| Swaps | Jupiter Swap API | Dust sweep: sell small coins before closing |
| Cache | Upstash Redis, in-memory fallback | Protects the API budget |
| Share images | `next/og` (`ImageResponse`) | Server-rendered PNG cards |
| Concurrency | `p-limit` | At most 5 CoinGecko calls in flight |
| Hosting | Vercel | Free live URL |

---

## Project structure

```
wallet-recap/
├── app/
│   ├── page.tsx                    # Landing: address input, wallet connect, period picker
│   ├── layout.tsx                  # Root layout + wallet provider
│   ├── recap/[address]/page.tsx    # Story recap
│   ├── health/[address]/page.tsx   # Wallet health + cleanup preview
│   └── api/
│       ├── recap/route.ts          # GET recap JSON (server only)
│       ├── health/route.ts         # GET token classification
│       └── og/route.tsx            # GET share card PNG
├── lib/
│   ├── coingecko.ts                # Typed CoinGecko client: cache, retries, concurrency
│   ├── cache.ts                    # Upstash Redis or in-memory cache + TTLs
│   ├── env.ts                      # Server env access
│   ├── types.ts                    # Recap, card, health types
│   ├── periods.ts                  # Week/month/year windows, 30-day splitting
│   ├── format.ts                   # $, %, SOL formatting (copy rules)
│   ├── address.ts                  # Solana address validation
│   ├── classify.ts                 # Keep / Sweep / Dead / Empty / Can't touch
│   ├── health.ts                   # Builds wallet health from RPC + CoinGecko
│   ├── recap/
│   │   ├── shared.ts               # Trade fetch + normalise, PnL, moves, totals
│   │   ├── weekly.ts
│   │   ├── monthly.ts
│   │   ├── yearly.ts               # 2026 Wrapped
│   │   └── traderType.ts
│   └── solana/
│       ├── accounts.ts             # Token accounts (SPL + Token-2022)
│       ├── cleanup.ts              # Build, re-check, simulate, send
│       └── jupiter.ts              # Dust sweep (stub)
├── components/
│   ├── AppShell.tsx                # App column + header + dock
│   ├── ui/                         # Toggle, CountUp, BigWord, useReveal (GSAP stagger)
│   ├── Header.tsx  Dock.tsx
│   ├── Landing.tsx  RecapView.tsx  StoryCard.tsx
│   ├── HealthView.tsx  HealthBuckets.tsx  CleanupPreview.tsx
│   ├── WalletProvider.tsx
│   └── Attribution.tsx             # "Data by CoinGecko API"
├── fixtures/                       # Real API responses saved on Day 1
├── scripts/verify-endpoints.sh     # Checks endpoints and saves fixtures
└── .env.example
```

---

## Getting started

**Requirements:** Node.js 20+ and npm, a CoinGecko API key with access to the on-chain wallet endpoints, and a Solana RPC URL (free Helius or QuickNode tier recommended).

```bash
git clone <this repo>
cd wallet-recap
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

**Check the CoinGecko endpoints and save fixtures** (reads the key from `.env.local`):

```bash
scripts/verify-endpoints.sh <WALLET_1> <WALLET_2>
```

Each endpoint should report `HTTP 200`. Responses are saved in `fixtures/`.

**Other scripts:**

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run lint` | ESLint |

---

## Environment variables

| Variable | Required | Where it's used | Notes |
|---|---|---|---|
| `COINGECKO_API_KEY` | Yes | Server | Never prefix with `NEXT_PUBLIC_` |
| `SOLANA_RPC_URL` | Recommended | Server | Reads token accounts for health. Falls back to public mainnet RPC, which is heavily rate-limited |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Recommended | Browser | Sends cleanup transactions. Use a key restricted to your domain |
| `UPSTASH_REDIS_REST_URL` | Optional | Server | Without Upstash, an in-memory cache is used (fine locally, lost on restart) |
| `UPSTASH_REDIS_REST_TOKEN` | Optional | Server | |
| `NEXT_PUBLIC_DEMO_WALLET` | Optional | Browser | Shows a "Try a demo wallet" button |
| `NEXT_PUBLIC_SITE_URL` | Optional | Both | Public address used in share-link previews. On Vercel the production URL is detected automatically |

`.env` and `.env.local` are git-ignored. Only `.env.example` is committed.

---

## API routes

### `GET /api/recap?address={wallet}&period={week|month|year}`

Returns the story cards and totals for a period.

```json
{
  "address": "…",
  "period": "week",
  "from": "2026-11-25T09:30:00.000Z",
  "to": "2026-12-02T09:30:00.000Z",
  "currency": "usd",
  "cards": [
    { "id": "net", "title": "Your week in one number", "value": "~+$120.00", "context": "14 trades across 6 tokens" },
    { "id": "worst", "title": "Worst move", "value": "-$54.10", "context": "BONK: sold for $21.60 (that's -71%)",
      "token": { "address": "…", "symbol": "BONK" } }
  ],
  "totals": { "netUsd": 120, "trades": 14, "tokensTouched": 6, "volumeUsd": 900 },
  "truncated": false,
  "generatedAt": "2026-12-02T09:30:00.000Z"
}
```

`truncated: true` means the wallet trades so much that not every trade was fetched, so the numbers are partial.

Errors: `400` for an invalid address or period, `502`/`503` when CoinGecko is unavailable. The `error` message is written for users.

### `GET /api/health?address={wallet}`

Returns every token account with its bucket and reason, counts and dollar value per bucket, and `recoverableLamports`.

### `GET /api/og?title=&value=&context=&period=&wallet=&symbol=&logo=`

Returns a 1200×630 PNG share card in the app's flat theme (Geist font, green/red number, lime tile with the coin's logo or flat bars). Logos are only loaded from CoinGecko's image hosts.

### `POST /api/share` and `GET /s/{id}`

The share sheet saves the card (known fields only, length-limited, CoinGecko logo hosts only) in Upstash for a year and gets back an 8-character id. `/s/{id}` is the short link people post; the same card always gets the same id. If saving fails, the sheet falls back to the long `/share?…` link.

### `GET /share?…same parameters…`

The link people share. Its Open Graph and X card tags point at `/api/og`, so X, Telegram and WhatsApp show the card as a large preview; visitors see the card and a **See my recap** button. In the app, **Share** opens a sheet with the preview, **Post on X** (pre-written post + link), the phone's share menu where available, **Copy link** and **Save image**.

---

## Caching and API budget

Hackathon access allows **500,000 calls and 500 requests per minute until Dec 31**.

| Data | Cache time |
|---|---|
| Token info (GT Score, authorities) | 24 hours |
| Wallet PnL | 10 minutes |
| Trades for a past, closed window | 7 days (it can't change; the limit keeps Redis small) |
| Trades for the current window | 10 minutes (window ends are rounded down to 10 minutes so repeat views share the cache) |
| Balances | 60 seconds |
| Prices | 60 seconds |

**Client rules:** at most 5 CoinGecko calls in flight; retry 429 and 5xx errors with exponential backoff (honouring `Retry-After`).

**Rough cost per recap:** a normal wallet's weekly recap takes about 3–10 calls; Wrapped about 30–60. Repeat views are nearly free thanks to the cache.

---

## Things we learned about the API

Found while verifying the endpoints with real Solana wallets on Day 1:

- **The wallet endpoints support Solana.** PnL, trades and balances all return real data with `networks=solana`.
- **PnL and balances return one object, not a list.** Per-token rows are in `data.attributes.token_stats` and `data.attributes.balances`, with wallet totals next to them. PnL pages through `page` and `per_page` (up to 300).
- **Trades come 100 per page**, ordered newest first, with `meta.next_cursor` for the next page. `from` and `to` take Unix seconds (or ISO dates), and the window can't exceed 30 days.
- **Balances already include price, 24h change and liquidity** (`total_reserve_in_usd`), which can save calls when sorting tokens.
- **The CDN caches error responses.** A temporary 500 was cached for about 60 seconds per exact URL, so plain retries kept getting the same error. The client changes the query parameter order on each retry so retries reach the origin.
- **Bot and token-creator wallets distort the numbers.** One test wallet sold 292 tokens it never bought (tokens it created), which looks like a huge profit. Those tokens are now excluded from best and worst move. Such wallets also make 100+ trades a day, which makes a yearly recap expensive, so they aren't good demo wallets.

---

## Testing

| What | How |
|---|---|
| Test wallets | (a) your own, (b) a very active memecoin wallet, (c) a quiet wallet, (d) a brand-new empty wallet, (e) a wallet with Token-2022 tokens |
| Numbers | Spot-check 3 trades per wallet against Solscan |
| Cleanup | Devnet first, then a mainnet wallet holding only junk; recovered SOL must match the preview |
| Phone | Run the whole flow on a real phone; most shared links are opened there |
| Failure cases | API timeout, invalid address, wallet rejects the signature, one transaction in a batch fails |

Real responses in `fixtures/` can be used to build and test the UI offline.

### Testing cleanup without a real wallet

`npm run test:cleanup` runs the app's real cleanup code on **Solana devnet** (free test network) with a throwaway wallet it creates in `.devnet/` (git-ignored). It sets up an empty SPL account, an empty Token-2022 account, a "dead" token and a token to keep, then checks:

- closing an account that still has tokens is blocked by simulation
- an account whose balance changed after the preview is dropped
- empties are closed, the dead token is burned and closed, the kept token is untouched, and the rent comes back

Last run (2026-12-02): all 15 checks passed; 3 accounts cleaned in one transaction, rent returned matched the preview minus the network fee.

### Trying the cleanup in the app with Phantom (devnet)

1. Install [Phantom](https://phantom.com), then **Settings → Developer Settings → Testnet Mode** on, network **Solana Devnet**. Copy your address.
2. Point the app at devnet in `.env.local`, then restart `npm run dev`:
   ```
   SOLANA_RPC_URL=https://api.devnet.solana.com
   NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
   ```
3. Give your wallet junk to clean (the test wallet pays, and sends you 0.01 devnet SOL for fees if needed):
   ```bash
   npm run devnet:junk -- <your Phantom devnet address>
   ```
4. Open `/health/<your address>`, connect Phantom, pick what to clean, tick the burn confirmation, and press **Clean**. Phantom asks once for all transactions; the app shows "Checking → Testing → Waiting for your wallet → Sending 1 of 1", then a receipt with the SOL recovered and Solscan links.
5. Set the two RPC lines back to mainnet when you're done.

The public devnet faucet no longer works from scripts, so on the first run it prints the test wallet's address: get 1 free devnet SOL for it at https://faucet.solana.com (sign in with GitHub, choose Devnet), then run it again.

---

## Deploying

Live at **https://wallet-recap.vercel.app**, linked to this GitHub repo: every push to `main` deploys automatically.

1. Push to GitHub and import the repo in Vercel (or `npx vercel link`).
2. Add the environment variables above in the Vercel project settings. Mark server secrets as sensitive.
3. Deploy with `NEXT_PUBLIC_DEMO_WALLET=DLw4jXF2bdjJ7y3da8W64NhddYSx2SZmB4xtEwwQzBtQ` and open its week and Wrapped recaps once so judges get cached results.
4. Lock the browser RPC key (`NEXT_PUBLIC_SOLANA_RPC_URL`) to your production domain in the RPC provider's dashboard. Locally, use an unrestricted key for that variable, since providers don't accept `localhost`.

`.vercelignore` keeps `.env*`, the devnet test key, local docs and fixtures out of CLI uploads.

**Why this demo wallet:** a real trader with 21 coins this year (all with logos, no same-name copycats), real buys and sells, both wins and losses (+$48k for the year, best trade +53%), and its Wrapped loads in about 4 seconds.

Before submitting, check that no key is in the git history:

```bash
git log -p | grep -i "CG-"
```

It should print nothing.

---

## Roadmap

| Day | Date | Goal |
|---|---|---|
| 1 | Wed Dec 2 | ✅ Verify endpoints, save fixtures, scaffold, CoinGecko client |
| 2 | Thu Dec 3 | Weekly + monthly recap complete (holdings change, quiet week, last-month comparison) |
| 3 | Fri Dec 4 | Wrapped complete: biggest miss, diamond hands, graveyard, real trader-type stats |
| 4 | Sat Dec 5 | Story card UI, period picker, loading screen (from the UI reference) |
| 5 | Sun Dec 6 | Wallet health on real wallets |
| 6 | Mon Dec 7 | Cleanup: sign and send; preview and receipt screens |
| 7 | Tue Dec 8 | Share cards, demo wallet, edge cases |
| — | Dec 14 | Polish, screenshots, demo video, X post |

**If time runs short, cut in this order:** dust swap, monthly comparison, trader types. The cleanup safety rules and the CoinGecko attribution are never cut.

**Out of scope:** other chains, accounts and logins beyond wallet connect, tax reports, NFTs.

---

## Attribution

**Data by [CoinGecko API](https://www.coingecko.com/en/api).** Attribution is shown on every screen that displays data.
