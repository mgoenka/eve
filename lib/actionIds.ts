/**
 * One Sparks request id (X-MG-Request-Id) per AI action, kept across the user's own "Try again".
 *
 * The kit's aiFetchJson already sends one id on every automatic retry of a single call. But when a call fails on
 * the client (a timeout, a dropped connection) the server may still finish it and charge it; the user then taps
 * Plan / Try again and, with a new id, the same evening would be made and charged a second time. So a call that
 * failed remembers its id for a little under the server's 3-minute replay window, and the same request sent again
 * reuses it: the server answers with the first try's result, charged 0 (or runs it as new if that try failed too).
 * A request that succeeded forgets its id, so asking for the same thing again later is a new action.
 */

/** A little under the server's REQUEST_REPLAY_MS (3 min), so a reused id is always still known there. */
export const FAILED_ID_MS = 170_000;

/** A short key for a request (url + body): FNV-1a over the text, so the user's words (or a photo) aren't kept. */
export function actionKey(url: string, body: unknown): string {
  let s = url + '\n';
  try {
    s += typeof body === 'string' ? body : JSON.stringify(body ?? null);
  } catch {
    s += String(body);
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${s.length}:${h.toString(36)}`;
}

export interface ActionIds {
  /**
   * The id to send for this request: the id of the same request still in flight (a double tap: the server answers
   * the second with the first one's result, charged once), else the failed try's id within FAILED_ID_MS, else new.
   */
  start(key: string): string;
  /** The request ended: 'ok' (the next identical request is a new action), 'failed' (keep the id for a retry) or 'aborted'. */
  finish(key: string, id: string, outcome: 'ok' | 'failed' | 'aborted'): void;
}

export function createActionIds(make: () => string, now: () => number = Date.now, ttlMs = FAILED_ID_MS): ActionIds {
  const failedIds = new Map<string, { id: string; until: number }>();
  const inFlight = new Map<string, { id: string; count: number }>();
  const prune = () => {
    const t = now();
    for (const [k, v] of failedIds) if (v.until <= t) failedIds.delete(k);
  };
  return {
    start(key) {
      prune();
      const running = inFlight.get(key);
      if (running) {
        running.count++;
        return running.id;
      }
      const id = failedIds.get(key)?.id ?? make();
      inFlight.set(key, { id, count: 1 });
      return id;
    },
    finish(key, id, outcome) {
      const running = inFlight.get(key);
      if (running && running.id === id && --running.count <= 0) inFlight.delete(key);
      if (outcome === 'ok') {
        failedIds.delete(key);
      } else if (outcome === 'failed') {
        prune();
        // A handful of different failed actions at most; never grow without bound.
        if (failedIds.size >= 50 && !failedIds.has(key)) failedIds.delete(failedIds.keys().next().value as string);
        failedIds.set(key, { id, until: now() + ttlMs });
      }
    },
  };
}
