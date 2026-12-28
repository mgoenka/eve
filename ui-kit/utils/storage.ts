/* generated from app-platform/ui-kit — edit there and re-sync. */
/** localStorage / sessionStorage access that never throws (private mode, quota, disabled storage). */
export function safeGet(key: string, store: 'local' | 'session' = 'local'): string | null {
  try {
    return (store === 'local' ? window.localStorage : window.sessionStorage).getItem(key);
  } catch {
    return null;
  }
}
export function safeSet(key: string, value: string, store: 'local' | 'session' = 'local'): boolean {
  try {
    (store === 'local' ? window.localStorage : window.sessionStorage).setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
export function safeRemove(key: string, store: 'local' | 'session' = 'local'): void {
  try {
    (store === 'local' ? window.localStorage : window.sessionStorage).removeItem(key);
  } catch {
    /* ignore */
  }
}
/**
 * `value` is the same kind as `like`: both arrays, both plain objects (not null), or the same typeof. A `like` of
 * null / undefined accepts anything. The guard for saved data with no validator of its own: a half-written,
 * hand-edited or other app's value ("null", a number where a list was) gives the default instead of a crash later.
 */
export function sameKind(value: unknown, like: unknown): boolean {
  if (like === null || like === undefined) return true;
  if (value === null || value === undefined) return false;
  if (Array.isArray(like)) return Array.isArray(value);
  if (typeof like === 'object') return typeof value === 'object' && !Array.isArray(value);
  return typeof value === typeof like;
}

/** Where keepUnreadable puts a saved value that could not be read: `${key}${UNREADABLE_SUFFIX}`. */
export const UNREADABLE_SUFFIX = ':unreadable';
const unreadableNow = new Set<string>();
/**
 * A saved value under `key` could not be read (it doesn't parse, or is another kind / shape than expected): keep the
 * raw text aside under `${key}:unreadable` (once: the first bad copy is never overwritten; empty values like "null"
 * and "[]" are not kept) before the app writes its default over it, and tell the kit's backup (takeUnreadable) that
 * the next value written here is a default, not the person emptying it. readJson, useLocalStorage and
 * useBackedUpState call it; an app's own JSON.parse of saved data can too. Never throws.
 */
export function keepUnreadable(key: string, raw: string, store: 'local' | 'session' = 'local'): void {
  if (key.endsWith(UNREADABLE_SUFFIX)) return;
  if (store === 'local') unreadableNow.add(key);
  if (/^\s*(?:null|undefined|\[\s*\]|\{\s*\}|""|)\s*$/.test(raw)) return;
  if (safeGet(key + UNREADABLE_SUFFIX, store) == null) safeSet(key + UNREADABLE_SUFFIX, raw, store);
}
/** keepUnreadable ran for localStorage `key` on this page since the last call (the backup's guard; clears it). */
export function takeUnreadable(key: string): boolean {
  return unreadableNow.delete(key);
}

/**
 * The JSON saved under `key`, else `fallback`: also when it doesn't parse, or when it is a different kind than the
 * fallback (null, or a number / string / array where the fallback is an object, see sameKind). `validate` checks the
 * shape further (return false to get the fallback). A value that can't be read is kept aside (keepUnreadable). Never
 * throws.
 */
export function readJson<T>(key: string, fallback: T, store: 'local' | 'session' = 'local', validate?: (value: unknown) => boolean): T {
  const raw = safeGet(key, store);
  if (raw == null) return fallback;
  try {
    const v: unknown = JSON.parse(raw);
    if (sameKind(v, fallback) && (!validate || validate(v))) return v as T;
  } catch {
    /* below */
  }
  keepUnreadable(key, raw, store);
  return fallback;
}

/**
 * Calls `fn` with the new value whenever localStorage `key` changes under this page: the kit's backup writing a
 * change synced from another device (it fires a 'storage' event), or another tab. Code that reads a key once and
 * keeps it in memory should re-read here, or its next save is made on an old copy. Returns a stop function.
 */
export function onStoredKeyChange(key: string, fn: (raw: string | null) => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {};
  const h = (e: Event) => {
    const ev = e as StorageEvent;
    if (ev.key !== key) return;
    try { if (ev.storageArea && ev.storageArea !== window.localStorage) return; } catch { /* no storage */ }
    fn(safeGet(key));
  };
  window.addEventListener('storage', h);
  return () => window.removeEventListener('storage', h);
}

/**
 * Fired on window by ErrorBoundary's "Erase and reload" just before it removes this app's saved keys:
 * `detail.keys` is the list of key names / prefixes ending in '*' (undefined: everything). The kit's backup listens:
 * it stops syncing and forgets its own records for those keys on this device only, so the erase never reaches the
 * person's other devices as deletions (the backup brings the data back on the next load instead).
 */
export const RESET_SAVED_DATA_EVENT = 'mg-reset-saved-data';
export interface ResetSavedDataDetail {
  keys?: string[];
}

/** `key` is one of `patterns` (exact names, or prefixes ending in '*'); no patterns = every key. */
export function matchesKeyPattern(key: string, patterns?: readonly string[]): boolean {
  if (!patterns || !patterns.length) return true;
  return patterns.some((p) => (p.endsWith('*') ? key.startsWith(p.slice(0, -1)) : key === p));
}
