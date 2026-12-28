/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Rooms this device was in (docs/open-rooms.md): a phone that joined, or a host that made a room, remembers it for
 * a day, so the "Join an open room" list (components/OpenRooms.tsx) can offer it again while it is still open.
 * This device only (never synced by the backup), newest first, at most 10. Names are case-insensitive: codes go
 * through roomCodeKey ("Comet 42" is comet42).
 */
import { graphemes, roomCodeKey } from './names';
import { readJson, safeSet } from './storage';

export interface RecentRoom {
  code: string;
  /** A short public name the app gave the room, if any (never a player's name). */
  label?: string;
  /** Last joined or created (ms). */
  at: number;
}

/** Rooms kept per app. */
export const RECENT_ROOMS_MAX = 10;
/** A room older than this is forgotten (rooms close long before; a code may be reused by someone else). */
export const RECENT_ROOMS_TTL_MS = 24 * 60 * 60_000;
const APP_RE = /^[a-z][a-z0-9-]{0,30}$/;
const LABEL_MAX = 40;

const keyOf = (appId: string): string | null => (APP_RE.test(appId) ? `mg:recent-rooms:${appId}` : null);
const cleanLabel = (v: unknown): string => (typeof v === 'string' ? graphemes(v.replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, LABEL_MAX).join('').trim() : ''); // whole characters, as the server's label

function load(appId: string, now: number): RecentRoom[] {
  const key = keyOf(appId);
  if (!key) return [];
  const raw = readJson<unknown>(key, []);
  if (!Array.isArray(raw)) return [];
  const out: RecentRoom[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const x = r as { code?: unknown; label?: unknown; at?: unknown };
    const code = roomCodeKey(x.code);
    const at = typeof x.at === 'number' && Number.isFinite(x.at) ? x.at : 0;
    // A clock moved back a little keeps the room; one stamped far in the future (a broken clock) is dropped.
    if (!code || seen.has(code) || now - at > RECENT_ROOMS_TTL_MS || at - now > 60 * 60_000) continue;
    seen.add(code);
    const label = cleanLabel(x.label);
    out.push(label ? { code, label, at } : { code, at });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, RECENT_ROOMS_MAX);
}

function save(appId: string, list: RecentRoom[]) {
  const key = keyOf(appId);
  if (key) safeSet(key, JSON.stringify(list.slice(0, RECENT_ROOMS_MAX)));
}

/**
 * Remember `code` for this app: call it when a phone is seated (the server's 'joined') and when a host's room is
 * made ('room-created'), with the code the server answered. The newest is first; the same room moves to the top.
 */
export function rememberRoom(appId: string, code: string, label?: string, now = Date.now()): void {
  const c = roomCodeKey(code);
  if (!c || !keyOf(appId)) return;
  const l = cleanLabel(label);
  const rest = load(appId, now).filter((r) => r.code !== c);
  save(appId, [l ? { code: c, label: l, at: now } : { code: c, at: now }, ...rest]);
}

/** This app's rooms from the last 24 h, newest first, at most 10. */
export function recentRooms(appId: string, now = Date.now()): RecentRoom[] {
  return load(appId, now);
}

/** Forget one room (left on purpose, or it was renamed: remember the new code instead). */
export function forgetRoom(appId: string, code: string, now = Date.now()): void {
  const c = roomCodeKey(code);
  if (!c || !keyOf(appId)) return;
  const list = load(appId, now);
  if (list.some((r) => r.code === c)) save(appId, list.filter((r) => r.code !== c));
}
