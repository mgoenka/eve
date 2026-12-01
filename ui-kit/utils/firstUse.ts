/* generated from app-platform/ui-kit — edit there and re-sync. */
import { safeGet, safeRemove, safeSet } from './storage';

/**
 * One-time help for first use (FirstUseTip): each tip id is shown until the player dismisses it, then never again
 * on this device. "Show tips again" in an app's settings calls resetFirstUseTips().
 */
const PREFIX = 'mg_tip_';
const ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const keyOf = (id: string) => (ID_RE.test(id) ? PREFIX + id : null);

export function firstUseSeen(id: string): boolean {
  const k = keyOf(id);
  return !k || safeGet(k) === '1';
}

export function markFirstUseSeen(id: string): void {
  const k = keyOf(id);
  if (k) safeSet(k, '1');
}

/** Show every tip again (all of this app's FirstUseTip ids). */
export function resetFirstUseTips(): void {
  try {
    const ls = window.localStorage;
    const ids: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k && k.startsWith(PREFIX)) ids.push(k);
    }
    for (const k of ids) safeRemove(k);
  } catch {
    /* no storage */
  }
}
