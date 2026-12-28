/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * "Join an open room" (docs/open-rooms.md): the rooms a landing/join screen can offer without typing a name.
 *  - network: rooms hosted on the same network (GET /api/open-rooms; server-kit/open-rooms);
 *  - recent: rooms this device was in during the last day (utils/recentRooms.ts) that are still open, any network;
 *  - nearby: rooms nearby Android phones offer with no internet (utils/nearby.ts browseNearby; the Android app only).
 * watchOpenRooms keeps that list fresh every 15 s while the page is visible (every minute after 10 idle minutes); components/OpenRooms.tsx shows it.
 */
import { graphemes, roomCodeKey } from './names';
import { browseNearby, type NearbyRoomSeen } from './nearby';
import { recentRooms } from './recentRooms';

export type OpenRoomSource = 'network' | 'nearby' | 'recent';

export interface OpenRoomRow {
  code: string;
  source: OpenRoomSource;
  /** Players connected now (unknown for nearby rooms). */
  players?: number;
  /** The app's short public name for the room, if it has one. */
  label?: string;
}

interface ServerRoom { code: string; players: number; label?: string }

/** Rows shown at most. */
export const OPEN_ROOMS_ROWS_MAX = 10;
export const OPEN_ROOMS_REFRESH_MS = 15_000;
/** How long each nearby look lasts (the Android shell scans for this long, then rests until the next refresh). */
export const OPEN_ROOMS_NEARBY_MS = 8_000;
/**
 * A screen left open with nobody touching it (a TV on the join screen all night) asks only every minute after this
 * long, instead of every 15 s; a tap, key or scroll brings the 15 s back at once. Cost: one request per screen.
 */
export const OPEN_ROOMS_IDLE_AFTER_MS = 10 * 60_000;
export const OPEN_ROOMS_IDLE_EVERY_MS = 60_000;

/** Short words for a row's tag. */
export const OPEN_ROOM_TAGS: Record<OpenRoomSource, string> = { network: 'On your Wi-Fi', nearby: 'Nearby', recent: 'You were here' };

/** The server's rooms, kept only when well formed (a room code, a player count). */
export function parseServerRooms(v: unknown): ServerRoom[] {
  if (!Array.isArray(v)) return [];
  const out: ServerRoom[] = [];
  for (const r of v) {
    if (!r || typeof r !== 'object') continue;
    const x = r as { code?: unknown; players?: unknown; label?: unknown };
    if (typeof x.code !== 'string' || !x.code || roomCodeKey(x.code) !== x.code) continue;
    const players = typeof x.players === 'number' && Number.isFinite(x.players) && x.players > 0 ? Math.floor(x.players) : 0;
    const label = typeof x.label === 'string' ? graphemes(x.label.replace(/[\u0000-\u001f\u007f<>]+/g, ' ').trim()).slice(0, 40).join('').trim() : '';
    out.push(label ? { code: x.code, players, label } : { code: x.code, players });
  }
  return out;
}

/**
 * One list from the three sources, each room once: rooms you were in first (most likely the one you want), then
 * your network's, then nearby ones; at most OPEN_ROOMS_ROWS_MAX.
 */
export function mergeOpenRooms(parts: { recent?: ServerRoom[]; network?: ServerRoom[]; nearby?: NearbyRoomSeen[]; labels?: Record<string, string> }): OpenRoomRow[] {
  const out: OpenRoomRow[] = [];
  const seen = new Set<string>();
  const add = (row: OpenRoomRow) => {
    if (!row.code || seen.has(row.code) || out.length >= OPEN_ROOMS_ROWS_MAX) return;
    seen.add(row.code);
    out.push(row);
  };
  const fromServer = (r: ServerRoom, source: OpenRoomSource): OpenRoomRow => {
    const label = r.label || parts.labels?.[r.code];
    return label ? { code: r.code, source, players: r.players, label } : { code: r.code, source, players: r.players };
  };
  for (const r of parts.recent ?? []) add(fromServer(r, 'recent'));
  for (const r of parts.network ?? []) add(fromServer(r, 'network'));
  for (const r of parts.nearby ?? []) {
    const code = roomCodeKey(r.code);
    if (code !== r.code) continue;
    const label = parts.labels?.[code];
    add(label ? { code, source: 'nearby', label } : { code, source: 'nearby' });
  }
  return out;
}

/** GET <apiBase>/api/open-rooms, with ?codes= for this device's recent rooms. */
export function openRoomsUrl(apiBase: string, codes: readonly string[]): string {
  const base = String(apiBase || '').replace(/\/+$/, '');
  const list = [...new Set(codes.map(roomCodeKey).filter(Boolean))].slice(0, 10);
  return `${base}/api/open-rooms${list.length ? `?codes=${list.join(',')}` : ''}`;
}

const sameRows = (a: OpenRoomRow[], b: OpenRoomRow[]) =>
  a.length === b.length && a.every((r, i) => r.code === b[i]!.code && r.source === b[i]!.source && r.players === b[i]!.players && r.label === b[i]!.label);

export interface WatchOpenRoomsOptions {
  /** The app's id (recent rooms are kept per app). */
  appId: string;
  /** Where the app's server is ('' = this site). */
  apiBase?: string;
  /** Also list rooms nearby (the Android app with Nearby; nothing elsewhere). */
  nearby?: boolean;
  /** The app's nearby scope (its nearbyTransport scope; only the ?nearbyDev=1 tabs use it). Default appId. */
  nearbyScope?: string;
  /** The rows, each time they change. */
  onChange: (rows: OpenRoomRow[]) => void;
  intervalMs?: number;
  /** Tests. */
  fetch?: typeof fetch;
  /** Clock (tests). */
  now?: () => number;
}

/**
 * Keeps the open-room list fresh: now, every 15 s while the page is visible, and when it comes back or the network
 * returns. Hidden: no requests and no nearby scans. Offline or a server error: the network and recent rows go (nearby
 * ones stay). A busy server (429) keeps the rows shown and is asked again after its Retry-After. Returns a stop function.
 */
export function watchOpenRooms(opts: WatchOpenRoomsOptions): () => void {
  const doFetch = opts.fetch ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  const every = Math.max(1000, opts.intervalMs ?? OPEN_ROOMS_REFRESH_MS);
  const doc = typeof document !== 'undefined' ? document : undefined;
  const win = typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : undefined;
  const visible = () => !doc || doc.visibilityState !== 'hidden';
  let stopped = false;
  let server: { network: ServerRoom[]; recent: ServerRoom[] } = { network: [], recent: [] };
  // Nearby: the last full look's rooms, plus what the current look has seen so far (a room doesn't blink out
  // between two looks; one that is gone drops when a look ends without it).
  let nearbyLast: NearbyRoomSeen[] = [];
  let nearbyNow: NearbyRoomSeen[] = [];
  let stopBrowse: (() => void) | null = null;
  let browseTimer: ReturnType<typeof setTimeout> | undefined;
  let ctl: AbortController | null = null;
  let rows: OpenRoomRow[] = [];
  const now = opts.now ?? Date.now;
  let touchedAt = now();
  let askedAt = -Infinity;
  /** The server said it is busy: no request before this (the list keeps its rows). */
  let busyUntil = 0;
  const onInput = () => {
    const wasIdle = now() - touchedAt >= OPEN_ROOMS_IDLE_AFTER_MS;
    touchedAt = now();
    if (wasIdle) tick(); // back from idle: fresh rows now, not at the next minute
  };

  const publish = () => {
    if (stopped) return;
    const labels: Record<string, string> = {};
    for (const r of recentRooms(opts.appId)) if (r.label) labels[r.code] = r.label;
    const nearbyRooms = [...nearbyNow, ...nearbyLast.filter((r) => !nearbyNow.some((n) => n.code === r.code))];
    const next = mergeOpenRooms({ recent: server.recent, network: server.network, nearby: nearbyRooms, labels });
    if (!sameRows(next, rows)) { rows = next; opts.onChange(next); }
  };

  const endLook = () => {
    clearTimeout(browseTimer);
    stopBrowse?.();
    stopBrowse = null;
  };
  const look = () => {
    if (!opts.nearby || stopBrowse) return;
    nearbyNow = [];
    stopBrowse = browseNearby((list) => { nearbyNow = list; publish(); }, { timeoutMs: OPEN_ROOMS_NEARBY_MS, scope: opts.nearbyScope ?? opts.appId });
    browseTimer = setTimeout(() => { endLook(); nearbyLast = nearbyNow; nearbyNow = []; publish(); }, OPEN_ROOMS_NEARBY_MS + 200);
  };

  const ask = async () => {
    ctl?.abort();
    if (!doFetch || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      server = { network: [], recent: [] };
      return publish();
    }
    const mine = new AbortController();
    ctl = mine;
    const giveUp = setTimeout(() => mine.abort(), 8000); // captive Wi-Fi: give up instead of piling up
    try {
      const res = await doFetch(openRoomsUrl(opts.apiBase ?? '', recentRooms(opts.appId).map((r) => r.code)), { cache: 'no-store', signal: mine.signal, credentials: 'omit' });
      // Busy (429): keep the rows the list already shows instead of blanking it, and wait as long as the server asks
      // (Retry-After, at most 2 min) before asking again. A 5xx still clears them (the server may really be broken).
      if (res.status === 429) {
        const after = Number(res.headers?.get?.('Retry-After'));
        busyUntil = now() + Math.min(120_000, Math.max(every, Number.isFinite(after) && after > 0 ? after * 1000 : 0));
        return;
      }
      busyUntil = 0;
      const data: unknown = res.ok ? await res.json() : null;
      if (stopped || ctl !== mine) return;
      const d = (data && typeof data === 'object' ? data : {}) as { rooms?: unknown; recent?: unknown };
      server = { network: parseServerRooms(d.rooms), recent: parseServerRooms(d.recent) };
    } catch {
      if (stopped || ctl !== mine) return;
      server = { network: [], recent: [] };
    } finally {
      clearTimeout(giveUp);
    }
    publish();
  };

  const tick = () => {
    if (stopped || !visible()) return;
    const t = now();
    if (t - touchedAt >= OPEN_ROOMS_IDLE_AFTER_MS && t - askedAt < OPEN_ROOMS_IDLE_EVERY_MS - 500) return;
    askedAt = t;
    if (t >= busyUntil) void ask();
    look();
  };
  const onVisibility = () => {
    if (visible()) (touchedAt = now()), tick();
    else endLook(); // no scanning behind a hidden page
  };
  tick();
  const timer = setInterval(tick, every);
  doc?.addEventListener?.('visibilitychange', onVisibility);
  win?.addEventListener('online', tick);
  win?.addEventListener('offline', tick);
  const INPUT = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
  for (const e of INPUT) win?.addEventListener(e, onInput, { passive: true, capture: true });
  return () => {
    stopped = true;
    clearInterval(timer);
    ctl?.abort();
    endLook();
    doc?.removeEventListener?.('visibilitychange', onVisibility);
    win?.removeEventListener('online', tick);
    win?.removeEventListener('offline', tick);
    for (const e of INPUT) win?.removeEventListener(e, onInput, { capture: true });
  };
}
