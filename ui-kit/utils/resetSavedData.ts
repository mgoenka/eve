/* generated from app-platform/ui-kit — edit there and re-sync. */
import { RESET_SAVED_DATA_EVENT, matchesKeyPattern, safeRemove, type ResetSavedDataDetail } from './storage';

/**
 * ErrorBoundary's "Erase and reload": removes this app's saved keys on this device (`keys`: names / prefixes ending in
 * '*'; undefined = all of this origin's storage; [] = nothing) and the service-worker caches. `keep` (same patterns)
 * is never erased, also when everything else is: the person's own data (a journal, a vault key) that a crash must
 * not cost them. The kit's backup hears it first and only forgets its copies of the erased keys here, so nothing is
 * deleted on the person's other devices.
 */
export async function clearSavedData(keys?: readonly string[], keep: readonly string[] = []) {
  // [] used to mean "everything" (Ledger passes [] so a crash never erases its saved data: round 13, reviewer I).
  if (keys && !keys.length) return;
  try {
    const stores: Array<[Storage, 'local' | 'session']> = [];
    try { stores.push([window.localStorage, 'local']); } catch { /* no storage */ }
    try { stores.push([window.sessionStorage, 'session']); } catch { /* no storage */ }
    const erase: Array<[string, 'local' | 'session']> = [];
    for (const [store, kind] of stores) {
      try {
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k && (!keys || matchesKeyPattern(k, keys)) && !(keep.length && matchesKeyPattern(k, keep))) erase.push([k, kind]);
        }
      } catch { /* blocked */ }
    }
    // The kit's backup first: it stops syncing and forgets its records for these keys on this device only. Without
    // this, its next scan saw the erased keys gone and pushed a deletion of them to every other device.
    // (detail.keys = [] would read as "every key" there, so an erase of nothing sends no event.)
    const erased = [...new Set(erase.map(([k]) => k))];
    try {
      const detail: ResetSavedDataDetail | null = keep.length ? (erased.length ? { keys: erased } : null) : keys ? { keys: [...keys] } : {};
      if (detail) window.dispatchEvent(new CustomEvent(RESET_SAVED_DATA_EVENT, { detail }));
    } catch {
      /* old browsers */
    }
    if (!keys && !keep.length) {
      try { window.localStorage.clear(); } catch { /* ignore */ }
      try { window.sessionStorage.clear(); } catch { /* ignore */ }
    } else {
      for (const [k, kind] of erase) safeRemove(k, kind);
    }
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {
    /* ignore */
  }
}
