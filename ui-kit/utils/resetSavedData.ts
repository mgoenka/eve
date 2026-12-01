/* generated from app-platform/ui-kit — edit there and re-sync. */
import { RESET_SAVED_DATA_EVENT, matchesKeyPattern, safeRemove, type ResetSavedDataDetail } from './storage';

/**
 * ErrorBoundary's "Erase and reload": removes this app's saved keys on this device (`keys`: names / prefixes ending in
 * '*'; none = all of this origin's storage) and the service-worker caches. The kit's backup hears it first and only
 * forgets its copies here, so nothing is deleted on the person's other devices.
 */
export async function clearSavedData(keys?: string[]) {
  try {
    // The kit's backup first: it stops syncing and forgets its records for these keys on this device only. Without
    // this, its next scan saw the erased keys gone and pushed a deletion of them to every other device.
    try {
      const detail: ResetSavedDataDetail = keys && keys.length ? { keys: [...keys] } : {};
      window.dispatchEvent(new CustomEvent(RESET_SAVED_DATA_EVENT, { detail }));
    } catch {
      /* old browsers */
    }
    if (keys && keys.length) {
      for (const store of [window.localStorage, window.sessionStorage]) {
        const all: string[] = [];
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k) all.push(k);
        }
        for (const k of all) {
          if (matchesKeyPattern(k, keys)) safeRemove(k, store === window.localStorage ? 'local' : 'session');
        }
      }
    } else {
      try { window.localStorage.clear(); } catch { /* ignore */ }
      try { window.sessionStorage.clear(); } catch { /* ignore */ }
    }
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {
    /* ignore */
  }
}
