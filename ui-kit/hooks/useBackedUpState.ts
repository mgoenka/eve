/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { keepUnreadable, onStoredKeyChange, safeGet, safeRemove, safeSet, sameKind } from '../utils/storage';

export interface UseBackedUpStateOptions<T> {
  /** Return false to ignore a stored value that doesn't look right (the initial value is used). */
  validate?: (value: unknown) => value is T;
}

/**
 * useState kept in localStorage under exactly `key` (no version suffix, unlike useLocalStorage), for keys the kit's
 * backup syncs (createKeyBackup / backupKeys). It re-reads the key whenever the backup brings a change from another
 * device (or another tab writes it), so the app's next save is made on the current copy, never an old one. Mark the
 * key `live: true` in its backup spec: without it the kit assumes an old copy and merges the save with the synced
 * change, which undoes a field the person set back to the value it had before that change.
 *
 *   const [triage, setTriage] = useBackedUpState('letter.triage.v1', {} as Triage);
 *
 * Returns [value, set, clear]; set takes a value or an updater, like useState. Never throws (private mode, quota).
 */
export function useBackedUpState<T>(
  key: string,
  initialValue: T | (() => T),
  options: UseBackedUpStateOptions<T> = {},
): [T, (next: T | ((prev: T) => T)) => void, () => void] {
  const validateRef = useRef(options.validate);
  validateRef.current = options.validate;
  const initialRef = useRef(initialValue);
  const fallback = (): T => (typeof initialRef.current === 'function' ? (initialRef.current as () => T)() : initialRef.current);
  const parse = (raw: string | null): T => {
    if (raw == null) return fallback();
    try {
      const v: unknown = JSON.parse(raw);
      const ok = validateRef.current;
      const d = fallback();
      if (ok ? ok(v) : sameKind(v, d)) return v as T; // no validator: another kind than the default (see sameKind) is the default
    } catch {
      /* below */
    }
    keepUnreadable(key, raw); // kept aside before the default is written over it
    return fallback();
  };

  const [value, setValue] = useState<T>(() => parse(safeGet(key)));

  // A different key: read it. A change from the backup or another tab: take it.
  useEffect(() => {
    setValue(parse(safeGet(key)));
    return onStoredKeyChange(key, (raw) => setValue(parse(raw)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      // Updaters see the stored copy, which may be newer than this render's (a sync landed in between).
      const current = parse(safeGet(key));
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(current) : next;
      try {
        safeSet(key, JSON.stringify(resolved));
      } catch {
        /* unserialisable: memory only */
      }
      setValue(resolved);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  const clear = useCallback(() => {
    safeRemove(key);
    setValue(fallback());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return [value, set, clear];
}
