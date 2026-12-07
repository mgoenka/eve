import { safeGet, safeRemove, safeSet } from './storage';

/**
 * A game left mid-way (Back, or the in-game home button) waits here until Resume or a new game.
 *
 * Every game already saves the screen in play under its host session key, so a reload lands on it. Leaving to setup
 * overwrites that save with the setup screen, so first set the game aside, whatever its format:
 *
 *   flushSnapshot();               // the game's own saver, so the copy is current
 *   parkGame(HOST_SESSION_KEY, 'Round 3 of 5');
 *   // setup shows ▶ Resume game while parkedGame(HOST_SESSION_KEY) is set
 *   resumeParkedGame(HOST_SESSION_KEY) && restoreFromSession();   // puts the save back, then restore as on a reload
 *   dropParkedGame(HOST_SESSION_KEY);   // a new game started: the old one is gone
 *
 * The copy is the saved text as is (the game's own format), so restoring it is the game's tested reload path.
 */
export interface ParkedGame {
  /** When it was set aside (ms). */
  at: number;
  /** A short line for the Resume button ("Round 3 of 5", "Mohit leads 1,200"), if the game gives one. */
  label?: string;
}

/** Older than this, a parked game is dropped (the same 6 hours most host sessions keep). */
export const PARKED_GAME_MAX_AGE = 6 * 60 * 60 * 1000;

const parkKey = (sessionKey: string) => `${sessionKey}__parked`;

interface Stored extends ParkedGame {
  raw: string;
}

function read(sessionKey: string, maxAgeMs: number): Stored | null {
  const text = safeGet(parkKey(sessionKey));
  if (!text) return null;
  try {
    const s = JSON.parse(text) as Stored;
    if (!s || typeof s.raw !== 'string' || typeof s.at !== 'number' || Math.abs(Date.now() - s.at) > maxAgeMs) throw new Error('stale');
    return s;
  } catch {
    safeRemove(parkKey(sessionKey));
    return null;
  }
}

/** Set aside the game saved under sessionKey. False when nothing is saved there. */
export function parkGame(sessionKey: string, label?: string): boolean {
  const raw = safeGet(sessionKey);
  if (!raw) return false;
  const s: Stored = { at: Date.now(), raw, ...(label ? { label } : {}) };
  return safeSet(parkKey(sessionKey), JSON.stringify(s));
}

/** The game waiting for Resume, or null. */
export function parkedGame(sessionKey: string, maxAgeMs = PARKED_GAME_MAX_AGE): ParkedGame | null {
  const s = read(sessionKey, maxAgeMs);
  return s ? { at: s.at, ...(s.label ? { label: s.label } : {}) } : null;
}

/** Put the parked game back under sessionKey (and stop parking it). False when there is none. */
export function resumeParkedGame(sessionKey: string, maxAgeMs = PARKED_GAME_MAX_AGE): boolean {
  const s = read(sessionKey, maxAgeMs);
  if (!s) return false;
  if (!safeSet(sessionKey, s.raw)) return false;
  safeRemove(parkKey(sessionKey));
  return true;
}

/** Forget the parked game (a new game started). */
export function dropParkedGame(sessionKey: string): void {
  safeRemove(parkKey(sessionKey));
}
