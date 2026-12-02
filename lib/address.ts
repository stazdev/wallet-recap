import { PublicKey } from "@solana/web3.js";

/** True for any valid base58 32-byte Solana public key. */
export function isSolanaAddress(value: string): boolean {
  try {
    new PublicKey(value);
    return value.length >= 32 && value.length <= 44;
  } catch {
    return false;
  }
}

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
