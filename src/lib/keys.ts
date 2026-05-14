/**
 * Convert a hex string (with or without "0x" prefix) to a Uint8Array.
 * Throws on invalid input.
 */
export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
  if (clean.length === 0 || clean.length % 2 !== 0) {
    throw new Error("Hex string must have an even, non-zero length");
  }
  if (!/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error("Hex string contains non-hex characters");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Derive a deterministic 32-byte seed from any pkey-like string.
 * Uses SHA-256 so any length of input produces a uniform 32-byte seed.
 * Different `label` values produce independent derived seeds from the same root,
 * which we use to generate multiple sub-accounts from one burner key.
 */
export async function deriveSeed(pkey: string, label: string = ""): Promise<Uint8Array> {
  const enc = new TextEncoder();
  // Normalize pkey: strip 0x prefix and lowercase.
  const norm = pkey.trim().replace(/^0x/i, "").toLowerCase();
  const input = enc.encode(norm + "|miden-testnet-app|" + label);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return new Uint8Array(digest);
}

/**
 * Generate a cryptographically-random 32-byte seed.
 * Used when the user generates a fresh burner key in-app.
 */
export function randomSeed(): Uint8Array {
  const buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  return buf;
}

/** Mask the middle of a long string for display. */
export function maskAddress(addr: string, head = 8, tail = 6): string {
  if (!addr) return "";
  if (addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}
