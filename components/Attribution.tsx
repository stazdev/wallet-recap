/** Required on every screen that shows data (hackathon rule). */
export function Attribution({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noopener noreferrer"
      className={`text-xs opacity-60 hover:opacity-100 ${className}`}
    >
      Data by CoinGecko API
    </a>
  );
}
