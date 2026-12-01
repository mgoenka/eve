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
export function readJson<T>(key: string, fallback: T, store: 'local' | 'session' = 'local'): T {
  const raw = safeGet(key, store);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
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
