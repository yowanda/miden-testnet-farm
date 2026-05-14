/**
 * Persistent storage helpers.
 *
 * We use:
 *   - sessionStorage for the burner pkey when the user picks "do not remember"
 *     (cleared on tab close)
 *   - localStorage for low-volume preferences (timezone, bot config, sticky offsets)
 *   - IndexedDB (Dexie-style) for larger persistent state (the SDK already
 *     manages its own store; this module covers our own app state)
 *
 * Per the user's stated preference, sensitive material (the burner pkey)
 * never leaves the browser.
 */

const PKEY_SESSION_KEY = "miden_burner_pkey_session";
const PKEY_PERSIST_KEY = "miden_burner_pkey_persist";
const REMEMBER_FLAG_KEY = "miden_burner_remember";

export type PkeyStorageMode = "session" | "persist";

export function getPkeyStorageMode(): PkeyStorageMode {
  const v = localStorage.getItem(REMEMBER_FLAG_KEY);
  return v === "1" ? "persist" : "session";
}

export function setPkeyStorageMode(mode: PkeyStorageMode): void {
  if (mode === "persist") {
    localStorage.setItem(REMEMBER_FLAG_KEY, "1");
  } else {
    localStorage.removeItem(REMEMBER_FLAG_KEY);
    localStorage.removeItem(PKEY_PERSIST_KEY);
  }
}

export function loadPkey(): string | null {
  const mode = getPkeyStorageMode();
  if (mode === "persist") {
    return localStorage.getItem(PKEY_PERSIST_KEY);
  }
  return sessionStorage.getItem(PKEY_SESSION_KEY);
}

export function savePkey(pkey: string): void {
  const mode = getPkeyStorageMode();
  if (mode === "persist") {
    localStorage.setItem(PKEY_PERSIST_KEY, pkey);
  } else {
    sessionStorage.setItem(PKEY_SESSION_KEY, pkey);
  }
}

export function clearPkey(): void {
  sessionStorage.removeItem(PKEY_SESSION_KEY);
  localStorage.removeItem(PKEY_PERSIST_KEY);
}

/** Generic JSON-backed localStorage helper for app config. */
export function getLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}
