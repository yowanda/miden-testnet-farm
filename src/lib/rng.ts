/**
 * Anti-detection RNG helpers.
 *
 * The goal is to make automated activity look statistically indistinguishable
 * from a real, manual user. Bot detection systems typically look for:
 *   - Fixed periodicity (every exactly N seconds)
 *   - Identical amounts every transaction
 *   - 24/7 activity with no sleep window
 *   - Same source account funding all sub-accounts
 *
 * The helpers in this file address each of these.
 */

/** Uniform integer in [min, max]. */
export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Uniform float in [min, max). */
export function randFloat(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

/**
 * Log-uniform pick: gives a more "natural" distribution for delays where
 * short and long pauses both happen but the average is somewhere in between.
 * E.g. logUniform(60, 1800) returns mostly values in the lower half but
 * occasionally up to 30 minutes.
 */
export function logUniform(minMs: number, maxMs: number): number {
  const a = Math.log(minMs);
  const b = Math.log(maxMs);
  return Math.exp(randFloat(a, b));
}

/** Returns true with probability p (0-1). */
export function chance(p: number): boolean {
  return Math.random() < p;
}

/** Pick a random element from a non-empty array. */
export function pick<T>(arr: readonly T[]): T {
  if (arr.length === 0) throw new Error("pick() on empty array");
  return arr[Math.floor(Math.random() * arr.length)]!;
}

/** Shuffle in-place (Fisher-Yates) and return. */
export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/**
 * Weighted pick. Throws if all weights are 0 or negative.
 * E.g. weightedPick([["send", 5], ["consume", 3], ["mint", 1]])
 */
export function weightedPick<T>(items: Array<readonly [T, number]>): T {
  const total = items.reduce((s, [, w]) => s + Math.max(0, w), 0);
  if (total <= 0) throw new Error("weightedPick(): all weights zero");
  let r = Math.random() * total;
  for (const [item, w] of items) {
    if (w <= 0) continue;
    r -= w;
    if (r <= 0) return item;
  }
  return items[items.length - 1]![0];
}

/**
 * Sleep window check. Returns true if "now" falls inside the user's
 * configured quiet hours (in the user's local timezone). When inside,
 * the bot should pause to mimic sleep.
 *
 * `from` and `to` are integer hours [0-23]. Wraps around midnight.
 */
export function isInQuietHours(now: Date, fromHour: number, toHour: number): boolean {
  if (fromHour === toHour) return false;
  const h = now.getHours();
  if (fromHour < toHour) {
    return h >= fromHour && h < toHour;
  }
  // wraps midnight, e.g. 23 -> 6
  return h >= fromHour || h < toHour;
}

/**
 * Sticky per-browser random offset (minutes [-60, +60]). Used to shift
 * the bot's overall activity window slightly so two browsers running the
 * same bot don't cluster in the same minute of the hour.
 */
export function getStickyOffsetMinutes(): number {
  const KEY = "miden_bot_sticky_offset_min";
  const existing = localStorage.getItem(KEY);
  if (existing != null) {
    const n = parseInt(existing, 10);
    if (!Number.isNaN(n)) return n;
  }
  const off = randInt(-60, 60);
  try {
    localStorage.setItem(KEY, String(off));
  } catch {
    /* ignore */
  }
  return off;
}

/** Sleep for `ms` milliseconds, can be aborted via AbortSignal. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort);
  });
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m`;
  return `${(ms / 3_600_000).toFixed(1)}h`;
}
