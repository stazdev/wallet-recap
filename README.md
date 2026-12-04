# Wallet Recap

> A weekly, monthly and yearly story of your Solana wallet: what you won, what you lost, what died, and a one-tap cleanup to start the next period fresh.

Built for the **Long Tail hackathon (Superteam Earn × CoinGecko API)**, **Analytics** track.

| | |
|---|---|
| **Live app** | https://wallet-recap.vercel.app |
| **Demo video** | https://youtu.be/4kp_IFrUctE (2 minutes) |
| **Demo wallet** | `DLw4jXF2bdjJ7y3da8W64NhddYSx2SZmB4xtEwwQzBtQ` |
| **Data** | [CoinGecko API](https://www.coingecko.com/en/api) |

> **Wallet note:** Solflare currently blocks cleanup transactions on wallet-recap.vercel.app with a "Scam site detected" warning. The site isn't on Solflare's public blocklists, so this looks like an automated flag on a new `vercel.app` domain. **Use Phantom or Backpack to try the cleanup.** Recaps, wallet health and sharing work with any wallet, or with just a pasted address. Cleanup transactions are built in your browser, simulated, and shown in full before you sign. The app never holds funds or keys.

---

## What it does

Most Solana users have no idea whether they won or lost this year, and many have SOL stuck in old token accounts for tokens that are now worthless. Wallet Recap answers both in plain English.

1. **Paste a wallet address or connect a wallet** (Phantom, Solflare, Backpack).
2. **Pick a period:** This week, This month, or 2026 Wrapped.
3. **Swipe through a story** of cards: your net result, the coins you traded, best and worst move, biggest miss, the token graveyard and your trader type.
4. **See your wallet's health:** every token sorted into Keep, Sweep, Dead, Empty or Can't touch, plus how much SOL is locked in old accounts.
5. **Clean up** (connected wallet only): close empty accounts, burn dead tokens, sell small coins for SOL, and get the rent back. You see every action before signing.
6. **Share a card** to X or anywhere else with a short link and a preview image.

It's built for a **casual user, not a pro trader**: it says "made" and "lost", not "realized PnL", and every number comes with context ("+$120, that's +34%").

---

## Screenshots

Taken on a phone-sized screen with the demo wallet.

| Home | Weekly recap | Coins you traded | Coin tree |
|---|---|---|---|
| <img src="screenshots/home.png" width="200" alt="Home screen: paste a wallet or try the demo, pick Wrapped, week or month"> | <img src="screenshots/weekly.png" width="200" alt="Weekly recap card: your week in one number"> | <img src="screenshots/coins.png" width="200" alt="Coins you traded card with a branching coin chart"> | <img src="screenshots/coin-tree.png" width="200" alt="Full coin tree with buy and sell branches per coin"> |

| Best trade | Trader type | Wrapped summary | Wallet health |
|---|---|---|---|
| <img src="screenshots/best-trade.png" width="200" alt="Best trade of the year card"> | <img src="screenshots/trader-type.png" width="200" alt="Trader type card: The Swing Trader"> | <img src="screenshots/wrapped-summary.png" width="200" alt="Wrapped summary with net result, trades, tokens and volume"> | <img src="screenshots/health.png" width="200" alt="Wallet health: keep, dead, empty and sweep buckets with SOL to get back"> |

**Share image**, shown when a recap link is posted on X or WhatsApp:

<img src="screenshots/share-image.png" width="600" alt="Share image: Your trader type, The Swing Trader, Data by CoinGecko API">

---

## How it works

```
Landing ──► Period picker ──► Story cards ──► Summary
   │          Week / Month / Wrapped             │
   │                                             ▼
   └───────────── connect wallet ──────► Wallet health
                                                 │
                                                 ▼
                          Cleanup preview ──► Sign ──► Receipt
```

- **Server side** (Next.js route handlers) talks to CoinGecko, so the API key never reaches the browser.
- **Browser side** builds and signs cleanup transactions with the connected wallet, so the server never touches funds.

---

## How CoinGecko API is used

CoinGecko is the source for every price, trade, profit/loss figure and token health signal in the app.

| Endpoint | What it powers |
|---|---|
| `GET /onchain/wallets/{address}/pnl?networks=solana` | Profit/loss per token, average buy price (cost basis), wallet totals |
| `GET /onchain/networks/solana/wallets/{address}/trades` | Every trade in a period, fetched in 30-day windows |
| `GET /onchain/wallets/{address}/balances?networks=solana` | Current holdings with price, value and liquidity |
| `GET /onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Logo, price, liquidity and main pool for 30 coins per call: logos, biggest miss, graveyard, token health |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/day` | Daily prices for "what changed" and the holdings part of the net result |

All calls go through [`lib/coingecko.ts`](lib/coingecko.ts) (server only), with caching, retries and at most 5 calls in flight.

**Notes from building with the API**

- PnL and balances return one object; per-token rows are in `data.attributes.token_stats` and `data.attributes.balances`.
- Trades come 100 per page, newest first, with `meta.next_cursor`; a window can't exceed 30 days.
- The CDN caches error responses for about 60 seconds per exact URL, so the client changes the query parameter order on each retry.
- Token-creator and bot wallets sell tokens they never bought, which looks like a huge profit. The app only counts the share of a sale that was actually bought.

---

## How Solana is used

| What | How |
|---|---|
| Wallet connect | `@solana/wallet-adapter-react`: Phantom, Solflare, and any Wallet Standard wallet (Backpack and others) |
| Reading token accounts | `getParsedTokenAccountsByOwner` for SPL Token and Token-2022, including frozen state and withheld transfer fees ([`lib/solana/accounts.ts`](lib/solana/accounts.ts)) |
| Closing empty accounts | `closeAccount`; the rent deposit (about 0.002 SOL) goes back to the owner |
| Removing dead tokens | `burnChecked` for the full balance, then `closeAccount`, in the **same** transaction |
| Selling small coins | Jupiter Swap API (`/quote` → `/swap`, 3% max slippage) sells each coin for SOL, then its empty account is closed ([`lib/solana/jupiter.ts`](lib/solana/jupiter.ts)) |
| Transactions | Versioned (v0) with a compute budget, about 10 accounts per transaction, simulated before signing, sent one by one ([`lib/solana/cleanup.ts`](lib/solana/cleanup.ts)) |

---

## How each number is calculated

| Number | Calculation | Code |
|---|---|---|
| **Week / month net result** | What you made or lost on sells (vs what you paid) **plus** how the coins you still hold moved in price over the period. Shown with `~` because it's an estimate. | [`lib/recap/weekly.ts`](lib/recap/weekly.ts) |
| **What changed** | Your biggest holdings' price change over the period, from daily candles of each coin's main pool | `holdingMoves()` in [`lib/recap/insights.ts`](lib/recap/insights.ts) |
| **Activity vs last month** | Trades and coins in the last 30 days vs the 30 days before | [`lib/recap/weekly.ts`](lib/recap/weekly.ts) |
| **Most traded coin** | The coin with the most USD traded in the month, and its share of all your volume | `coinActivity()` |
| **Coins you traded** | Per coin: number of buys and sells, and USD volume | `coinActivity()` in [`lib/recap/shared.ts`](lib/recap/shared.ts) |
| **Best / worst move** | For each token sold: sell value − (average buy price × amount sold), counting only the share you actually bought | `movesInPeriod()` in [`lib/recap/shared.ts`](lib/recap/shared.ts) |
| **Already dead / graveyard** | Coins you traded that now have no price or under $1,000 of liquidity. Well-known coins never count. | `deadCoins()` |
| **Year net result** | Realized + unrealized profit/loss from the PnL endpoint | [`lib/recap/yearly.ts`](lib/recap/yearly.ts) |
| **Year in numbers** | Trade count, distinct tokens, total buy + sell volume for 2026 | `totals()` |
| **Biggest miss** | For coins you sold this year: (current price − average sell price) × amount sold. Needs 1.25× or more and $10k+ liquidity so a thin price can't fake it. | `biggestMiss()` |
| **Diamond hands** | A coin you still hold, bought 90+ days ago, that's up at least 10% and $5 | `diamondHands()` |
| **Locked SOL** | Rent held in Empty and Dead token accounts: what cleanup can recover now | `summarize()` in [`lib/classify.ts`](lib/classify.ts) |
| **Trader type** | First matching rule below | [`lib/recap/traderType.ts`](lib/recap/traderType.ts) |

Tokens with no known cost (airdrops, transfers in, tokens you created) are left out of best and worst move, otherwise a free token would always look like your best trade. Copycat coins that reuse a real coin's name are labelled "fake".

### Trader types

| Label | Rule |
|---|---|
| The Collector | Touched 50+ tokens and sells fewer than a quarter as often as buys |
| Paper Hands | Typical hold under 24 hours and has a "biggest miss" |
| Diamond Hands | More than half of current value (at least $100) is in tokens held 6+ months |
| The Steady One | Under 30 trades, mostly SOL, stablecoins and blue chips |
| The Degen | 50+ coins, under 10% of volume in well-known coins |
| The Day Trader | Typical hold under a day, 50+ trades |
| The Swing Trader | Typical hold between a day and 60 days, 30+ trades |
| The Explorer | Everyone else |

"Typical hold" pairs each sell with the oldest earlier buy of the same coin and takes the median.

---

## Token health rules

Every token account is sorted into one bucket ([`lib/classify.ts`](lib/classify.ts)), each with a plain-English reason such as "Less than $300 of liquidity, so you can't really sell it."

| Bucket | Rule | Action |
|---|---|---|
| **Can't touch** | Frozen account, or Token-2022 with withheld fees | Shown, never touched |
| **Empty** | Balance is 0 | Close account, get rent back |
| **Keep** | On the protected list, or worth $1 or more | Nothing |
| **Dead** | No price, **or** liquidity under $1,000, **or** no trades in 30+ days | Burn, then close |
| **Sweep** | Worth under $1, but still sellable | Optional "Sell and close": sold for SOL through Jupiter, then closed |

**Protected list** (never burned, never preselected): SOL/wSOL, USDC, USDT, JitoSOL, mSOL, bSOL.

---

## Cleanup and safety

1. **The preview lists every action.** Nothing in Keep is ever selected; only empty accounts are preselected.
2. **Burning needs an explicit "I understand this can't be undone" toggle.**
3. **Balances are re-fetched right before building transactions.** Any account that changed since the preview is dropped, with the reason shown.
4. **An account with tokens in it is never closed** unless those tokens are burned or sold first.
5. **Every transaction is simulated before you're asked to sign.** Failures are shown in plain words ("Not enough SOL to pay the network fee").
6. **Transactions are sent one at a time** with progress ("3 of 5 done"), and one failure doesn't stop the rest. The receipt links each one on Solscan.

Tested on devnet and on a real mainnet wallet (sell, burn and close).

---

## Design

Flat and soft: a warm-gray background, frosted tiles with large rounded corners, one lime accent and dark pill buttons. No drop shadows.

- **Motion (GSAP):** staggered entrances, numbers that count up, story cards that slide in, a progress bar that auto-advances (hold to pause, tap or swipe to move).
- **Coins you traded:** an animated hub-and-spoke chart with your wallet in the middle. Tap it for the full tree: every coin branching into **Bought** and **Sold**, filterable by All / Bought / Sold.
- **Illustrations** are drawn in code, one per card.
- Respects reduced motion.

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components) + TypeScript |
| Styling | Tailwind CSS 4 |
| Motion | GSAP (`@gsap/react`) |
| Wallet | `@solana/wallet-adapter-react` |
| Solana | `@solana/web3.js` + `@solana/spl-token` |
| Swaps | Jupiter Swap API |
| Cache | Upstash Redis, in-memory fallback |
| Share images | `next/og` |
| Hosting | Vercel |

---

## Project structure

```
wallet-recap/
├── app/
│   ├── page.tsx                    # Landing
│   ├── recap/[address]/            # Story recap
│   ├── health/[address]/           # Wallet health + cleanup
│   ├── share/  s/[id]/             # Shared card pages
│   └── api/
│       ├── recap/                  # Recap JSON
│       ├── health/                 # Token classification
│       ├── og/                     # Share image PNG
│       ├── share/                  # Short links
│       └── warm/                   # Daily cron: keeps the demo wallet cached
├── lib/
│   ├── coingecko.ts                # CoinGecko client
│   ├── cache.ts                    # Upstash or in-memory cache
│   ├── classify.ts  health.ts      # Wallet health
│   ├── coins.ts                    # Real vs copycat coins
│   ├── share.ts  shareStore.ts     # Share links
│   ├── recap/                      # Weekly, monthly, Wrapped, trader type
│   └── solana/                     # Token accounts, cleanup, Jupiter
├── components/                     # Screens, story cards, coin tree, cleanup
├── scripts/                        # Endpoint check and devnet cleanup tests
├── fixtures/                       # Real API responses for offline work
└── screenshots/
```

---

## Getting started

**Requirements:** Node.js 20+, a CoinGecko API key with the on-chain wallet endpoints, and a Solana RPC URL (Helius free tier works).

```bash
git clone https://github.com/stazdev/wallet-recap.git
cd wallet-recap
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

| Variable | Required | Notes |
|---|---|---|
| `COINGECKO_API_KEY` | Yes | Server only |
| `SOLANA_RPC_URL` | Recommended | Server: reads token accounts. Falls back to the public RPC, which is heavily rate-limited |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Recommended | Browser: sends cleanup transactions. Use a key locked to your domain |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Optional | Without them an in-memory cache is used |
| `NEXT_PUBLIC_DEMO_WALLET` | Optional | Shows "Try a demo wallet" |
| `NEXT_PUBLIC_SITE_URL` | Optional | Public URL for share previews (detected automatically on Vercel) |
| `CRON_SECRET` | Optional | Protects `/api/warm` |

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Develop, build, run |
| `npm run lint` | ESLint |
| `npm run test:cleanup` | Runs the real cleanup code on devnet with a throwaway wallet and checks the safety rules |
| `npm run devnet:junk -- <address>` | Gives a devnet wallet junk accounts to try the cleanup in the app |

---

## API routes

| Route | Returns |
|---|---|
| `GET /api/recap?address=&period=week\|month\|year` | Story cards, totals and coins for the period. `truncated: true` means the wallet trades so much that the numbers are partial |
| `GET /api/health?address=` | Every token account with its bucket and reason, counts, value per bucket and recoverable SOL |
| `GET /api/og?title=&value=&context=&period=&wallet=&symbol=&logo=` | 1200×630 share image |
| `POST /api/share`, `GET /s/{id}` | Saves a card and returns a short link; the page shows the card with a large preview on X, Telegram and WhatsApp |

Errors return a user-readable `error` message: `400` for a bad address or period, `502`/`503` when CoinGecko is unavailable.

---

## Caching

| Data | Cache time |
|---|---|
| Trades for a past 30-day window | 7 days (they can't change) |
| Trades for the current window, wallet PnL | 10 minutes |
| Token info | 24 hours |
| Balances and prices | 60 seconds |

A weekly recap takes about 3–10 CoinGecko calls and Wrapped about 30–60; repeat views are served from the cache.

---

## Attribution

**Data by [CoinGecko API](https://www.coingecko.com/en/api).** Shown on every screen that displays data.
