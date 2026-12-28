/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { keepUnreadable, safeGet, safeRemove, safeSet, sameKind } from '../utils/storage';

export interface UseLocalStorageOptions<T> {
  /** Bump when the stored shape changes; old versions are ignored (and removed). Default 1. */
  version?: number;
  /** Optional guard: return false to discard a stored value that doesn't look right. Without one, a value of another
   * kind than the initial one (null, a number where a list was: see sameKind) gives the initial value. */
  validate?: (value: unknown) => value is T;
}

/**
 * useState persisted to localStorage under `${key}:v${version}`. Never throws (private mode, quota),
 * syncs across tabs. Returns [value, setValue, clear].
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T | (() => T),
  options: UseLocalStorageOptions<T> = {},
): [T, (next: T | ((prev: T) => T)) => void, () => void] {
  const version = options.version ?? 1;
  const fullKey = key + ':v' + version;
  const validateRef = useRef(options.validate);
  validateRef.current = options.validate;

  const read = useCallback((): T => {
    const fallback = typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
    const raw = safeGet(fullKey);
    if (raw == null) return fallback;
    try {
      const parsed: unknown = JSON.parse(raw);
      const v = validateRef.current;
      if (v ? v(parsed) : sameKind(parsed, fallback)) return parsed as T;
    } catch {
      /* below */
    }
    keepUnreadable(fullKey, raw); // kept aside before the default is written over it
    return fallback;
    // initialValue intentionally not a dependency (like useState)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey]);

  const [value, setValue] = useState<T>(read);

  // Re-read if the key changes.
  const keyRef = useRef(fullKey);
  useEffect(() => {
    if (keyRef.current !== fullKey) {
      keyRef.current = fullKey;
      setValue(read());
    }
  }, [fullKey, read]);

  // Remove older versions once.
  useEffect(() => {
    for (let v = 0; v < version; v++) safeRemove(key + ':v' + v);
    if (version > 1) safeRemove(key);
  }, [key, version]);

  // Cross-tab sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === fullKey) setValue(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [fullKey, read]);

  // The newest value, also between a set() and the render it causes (two sets in one handler chain correctly).
  // Kept here, not in an effect, so a set() in a promise started in the same handler reads the newest one.
  const latest = useRef(value);
  latest.current = value;
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      // Saved now, not inside a state updater: React drops queued updaters when the component unmounts in the same
      // tick (set, then navigate away), and that write was lost with it.
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(latest.current) : next;
      latest.current = resolved;
      try {
        safeSet(fullKey, JSON.stringify(resolved));
      } catch {
        /* unserialisable — keep in memory only */
      }
      setValue(resolved);
    },
    [fullKey],
  );

  const clear = useCallback(() => {
    safeRemove(fullKey);
    setValue(typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey]);

  return [value, set, clear];
}
