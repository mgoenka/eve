/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useRef, useState } from 'react';

/**
 * Keeps the screen awake while `enabled` is true (host / TV screens during a game).
 * Re-acquires after the tab becomes visible again. Silently no-ops where unsupported.
 */
export function useWakeLock(enabled: boolean): { supported: boolean; active: boolean } {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [active, setActive] = useState(false);
  const sentinel = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!enabled || !supported) return;
    let cancelled = false;
    // One request at a time: a tab shown again while the first request is still pending would otherwise take a
    // second lock, and only one of them was ever released (the screen then stayed on after the game).
    let requesting = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || sentinel.current || requesting) return;
      requesting = true;
      try {
        const s = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void s.release().catch(() => {});
          return;
        }
        sentinel.current = s;
        setActive(true);
        s.addEventListener('release', () => {
          if (sentinel.current !== s) return; // an older lock (released by the system) must not clear the new one
          sentinel.current = null;
          if (!cancelled) setActive(false);
        });
      } catch {
        if (!cancelled) setActive(false);
      } finally {
        requesting = false;
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      const s = sentinel.current;
      sentinel.current = null;
      if (s) void s.release().catch(() => {});
      setActive(false);
    };
  }, [enabled, supported]);

  return { supported, active };
}
