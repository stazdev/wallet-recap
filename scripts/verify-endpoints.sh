#!/usr/bin/env bash
# Day 1: confirm CoinGecko wallet endpoints support Solana and save fixtures.
# Usage: scripts/verify-endpoints.sh <WALLET> [<WALLET> ...]
# Reads COINGECKO_API_KEY from .env.local if not already set.
set -euo pipefail

cd "$(dirname "$0")/.."
if [[ -z "${COINGECKO_API_KEY:-}" && -f .env.local ]]; then
  COINGECKO_API_KEY="$(grep -E '^COINGECKO_API_KEY=' .env.local | cut -d= -f2-)"
fi
: "${COINGECKO_API_KEY:?Set COINGECKO_API_KEY in .env.local first}"
[[ $# -ge 1 ]] || { echo "Usage: $0 <WALLET> [<WALLET> ...]"; exit 1; }

BASE="https://pro-api.coingecko.com/api/v3"
mkdir -p fixtures

fetch() {
  local name="$1" url="$2"
  local code
  code=$(curl -s -o "fixtures/$name.json" -w "%{http_code}" "$url" -H "x-cg-pro-api-key: $COINGECKO_API_KEY")
  local size
  size=$(wc -c < "fixtures/$name.json" | tr -d ' ')
  printf "  %-40s HTTP %s  %s bytes\n" "$name" "$code" "$size"
}

for W in "$@"; do
  short="${W:0:6}"
  echo "Wallet $W"
  fetch "pnl_$short"      "$BASE/onchain/wallets/$W/pnl?networks=solana&per_page=300"
  fetch "trades_$short"   "$BASE/onchain/networks/solana/wallets/$W/trades"
  fetch "balances_$short" "$BASE/onchain/wallets/$W/balances?networks=solana"
done

echo
echo "Saved to fixtures/. Check each file: HTTP 200 with a non-empty data array means Solana works."
