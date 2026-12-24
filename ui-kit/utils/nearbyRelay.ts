/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Mixed rooms (docs/nearby-play.md): a host whose room is ONLINE also offers it nearby, so phones with no internet
 * can still join. Each nearby phone talks the localRoom protocol to the host's device as it would to an offline
 * room; the host's device opens one Socket.IO connection to the game server per phone and passes the frames through
 * (the phone's events up, the server's events down, acks both ways). The server sees an ordinary player; the
 * phone's game code doesn't know it is relayed. Nobody picks anything: the host's app does this by itself.
 *
 *   relayRoomNearby(scope, room, () => import('socket.io-client'))   // after the host's online room exists
 *   relayRoomRenamed(next)                                           // the room was renamed (old name kept as alias)
 *   stopRelay()                                                      // leaving / new game / page closing
 *
 * Shared rooms (server-kit/cluster, docs/shared-rooms.md): each upstream names its room in the handshake (mgRoom, as
 * createRoomRoute does), so it reaches the instance that holds the room wherever it lands. It starts with the relayed
 * room and follows the code of any join / create / rejoin event the phone sends (reconnecting first if it differs).
 *
 * The Nearby devices permission is asked at most once for this (a host who said no isn't asked again on every
 * game); Bluetooth is never switched on for it (an offline host is asked, a relay just doesn't start).
 */
import { DEAD_AFTER_MS, KEEPALIVE_MS, LOCAL_ROOM_PROTOCOL, type Link } from './localRoom';
import { nearbyTransport, type NearbyRoomOffer, type NearbyTransport } from './nearby';
import { createRoomRoute, routeCode, type RoomRoute } from './roomRoute';

type Listener = (...args: any[]) => void;

/** The parts of a socket.io-client Socket a relay uses. */
export interface RelayUpstream {
  readonly connected: boolean;
  readonly id: string | undefined;
  on(ev: string, fn: Listener): unknown;
  once(ev: string, fn: Listener): unknown;
  onAny(fn: (ev: string, ...args: any[]) => void): unknown;
  emit(ev: string, ...args: unknown[]): unknown;
  disconnect(): unknown;
  /** socket.io-client's Socket has it: used to reconnect when the phone joins another room than the one named. */
  connect?(): unknown;
}

/** Events that pick a room: their first argument names it ({ roomCode | room | code } or the code itself). */
const ROOM_EVENT = /join|create|rejoin/i;
/** The room a phone's event picks ('' = none). */
export function roomOfRelayedEvent(ev: string, args: readonly unknown[]): string {
  if (!ROOM_EVENT.test(ev)) return '';
  const a = args[0];
  if (typeof a === 'string') return routeCode(a);
  if (!a || typeof a !== 'object') return '';
  const o = a as Record<string, unknown>;
  for (const k of ['roomCode', 'room', 'code']) if (typeof o[k] === 'string' && o[k]) return routeCode(o[k]);
  return '';
}

/** Frames the phone sends (see localRoom.ts). */
type Frame =
  | { t: 'hello'; v: number }
  | { t: 'ev'; ev: string; a: unknown[]; k?: number }
  | { t: 'ping' }
  | { t: 'bye' };

const RESERVED = new Set(['connect', 'connect_error', 'disconnect', 'disconnecting', 'newListener', 'removeListener']);
/** How long the host's device waits for the server when a phone arrives (ms). */
const UPSTREAM_CONNECT_MS = 8000;
const MAX_FRAME = 64 * 1024;

/**
 * Pass one nearby phone's link through to the game server. `connect` opens a fresh upstream socket (not yet
 * connected is fine; it is connected here) and should pass `route.auth` as its auth, so the handshake names the
 * room (`room` to start with, then whatever the phone joins). Resolves when the link is closed.
 */
export function relayLink(link: Link, connect: (route: RoomRoute) => Promise<RelayUpstream>, room = ''): void {
  let up: RelayUpstream | null = null;
  let open = true;
  const route = createRoomRoute();
  route.set(room);
  /** The upstream is reconnecting to reach the phone's room: its disconnect is not the server going away. */
  let moving = false;
  const send = (f: unknown) => { if (open) { try { link.send(JSON.stringify(f)); } catch { /* gone */ } } };
  const end = () => {
    if (!open) return;
    open = false;
    clearInterval(watchdog);
    try { up?.disconnect(); } catch { /* ignore */ }
    link.close();
  };
  // A phone that went silent (out of range with no 'disconnected' from the radio) lets its server seat go, as an
  // offline room's watchdog does (phones ping every KEEPALIVE_MS).
  let lastSeen = Date.now();
  const watchdog = setInterval(() => { if (Date.now() - lastSeen > DEAD_AFTER_MS) end(); }, KEEPALIVE_MS);
  (watchdog as unknown as { unref?: () => void }).unref?.();
  link.onClose(() => { open = false; clearInterval(watchdog); try { up?.disconnect(); } catch { /* ignore */ } });
  link.onMessage((data) => {
    if (!open || typeof data !== 'string' || data.length > MAX_FRAME) return;
    lastSeen = Date.now();
    let f: Frame | null = null;
    try { f = JSON.parse(data) as Frame; } catch { return; }
    if (!f || typeof f !== 'object') return;
    if (f.t === 'ping') { send({ t: 'pong' }); return; }
    if (f.t === 'bye') { end(); return; }
    if (f.t === 'hello') {
      if (up) return;
      if (f.v !== LOCAL_ROOM_PROTOCOL) { send({ t: 'refuse', why: 'version' }); end(); return; }
      void openUpstream();
      return;
    }
    if (f.t === 'ev' && up && typeof f.ev === 'string' && !RESERVED.has(f.ev) && Array.isArray(f.a)) {
      // Joining or creating a room: the upstream must be on the instance that has it (emits wait for the reconnect).
      const code = roomOfRelayedEvent(f.ev, f.a);
      if (code) {
        const u = up;
        if (typeof u.connect === 'function') {
          // Set first: moveTo's disconnect fires synchronously.
          const was = moving;
          moving = true;
          moving = route.moveTo({ get connected() { return u.connected; }, connect: () => u.connect!(), disconnect: () => u.disconnect() }, code) || was;
        } else route.set(code);
      }
      const k = f.k;
      if (typeof k === 'number') up.emit(f.ev, ...f.a, (...res: unknown[]) => send({ t: 'ack', k, a: res.filter((x) => typeof x !== 'function') }));
      else up.emit(f.ev, ...f.a);
    }
  });

  async function openUpstream() {
    let s: RelayUpstream;
    try {
      s = await connect(route);
    } catch {
      send({ t: 'refuse', why: 'offline' });
      end();
      return;
    }
    if (!open) { try { s.disconnect(); } catch { /* ignore */ } return; }
    up = s;
    const ready = () => {
      if (!open) return;
      // The server's events go down as they are (functions can't cross the link; server-side acks aren't used).
      s.onAny((ev: string, ...args: unknown[]) => send({ t: 'ev', ev, a: args.filter((x) => typeof x !== 'function') }));
      // The server went away: the phone sees its room drop and redials (and rejoins by its seat token).
      s.on('disconnect', () => { if (moving) return; send({ t: 'bye' }); end(); });
      s.on('connect', () => { moving = false; });
      s.on('connect_error', () => { if (moving) { moving = false; send({ t: 'bye' }); end(); } });
      send({ t: 'welcome', id: s.id || `r${Date.now().toString(36)}` });
    };
    if (s.connected) { ready(); return; }
    const timer = setTimeout(() => { send({ t: 'refuse', why: 'offline' }); end(); }, UPSTREAM_CONNECT_MS);
    s.once('connect', () => { clearTimeout(timer); ready(); });
    s.once('connect_error', () => { clearTimeout(timer); send({ t: 'refuse', why: 'offline' }); end(); });
  }
}

// ---- the host's side: one relayed room per page ----

type IoLoader = () => Promise<{ io: (opts?: any) => unknown }>;

let transport: NearbyTransport | null | undefined;
let offer: NearbyRoomOffer | null = null;
let relayRoom = '';
let aliases: string[] = [];
let loader: IoLoader | null = null;
let ioOpts: Record<string, unknown> = {};
let starting: Promise<void> | null = null;
const links = new Set<Link>();
/** A phone has come in under the current offer. */
let anyPhone = false;
/** When the relay started: a name change in the first moments, before any phone, is the server picking a free name. */
let startedAt = 0;
let createGraceMs = 5000;
/** Bumped by every start and stop: a start that was overtaken (the host left while it waited) does nothing. */
let gen = 0;
/** Bumped by every advertise(): a rename re-advertising while the first offer was still being set up wins. */
let advertising = 0;

const key = (room: string) => room.trim().toLowerCase();
const ASKED_KEY = 'mgNearbyRelayAsked';

function asked(): boolean {
  try { return localStorage.getItem(ASKED_KEY) === '1'; } catch { return true; }
}
function markAsked(): void {
  try { localStorage.setItem(ASKED_KEY, '1'); } catch { /* ignore */ }
}

/** Ready to advertise without nagging: granted (asking once if never asked) and the radios already on. */
async function readyForRelay(t: NearbyTransport): Promise<boolean> {
  if (t.kind === 'dev') return true;
  if (!t.status) return false;
  const s = await t.status().catch(() => null);
  if (!s?.available) return false;
  if (s.permission === 'granted') return s.radios;
  if (asked()) return false;
  markAsked();
  return t.prepare();
}

type AuthCb = (data: Record<string, unknown>) => void;
/** The app's own auth option (an object, or socket.io-client's callback form), then the relay's room on top. */
function routedAuth(base: unknown, route: RoomRoute): (cb: AuthCb) => void {
  return (cb) => route.auth((mine) => {
    const done = (b: unknown) => cb({ ...(b && typeof b === 'object' ? (b as Record<string, unknown>) : {}), ...mine });
    if (typeof base === 'function') (base as (cb: AuthCb) => void)(done);
    else done(base);
  });
}

function connectUpstream(route?: RoomRoute): Promise<RelayUpstream> {
  const load = loader;
  if (!load) return Promise.reject(new Error('no socket loader'));
  const auth = route ? routedAuth(ioOpts.auth, route) : ioOpts.auth;
  return load().then(({ io }) => io({ ...ioOpts, ...(auth !== undefined ? { auth } : {}), forceNew: true, reconnection: false, autoConnect: true }) as RelayUpstream);
}

async function advertise(): Promise<void> {
  const t = transport;
  if (!t || !relayRoom) return;
  const mine = gen;
  const turn = ++advertising;
  offer?.stop();
  offer = null;
  for (const l of [...links]) l.close();
  links.clear();
  const next = await t.offer(relayRoom, (link) => {
    // An offer that was overtaken: leave the phone alone (the current offer sees the same connection).
    if (gen !== mine || advertising !== turn) return;
    anyPhone = true;
    links.add(link);
    link.onClose(() => links.delete(link));
    relayLink(link, connectUpstream, relayRoom);
  }, { aliases });
  // stopRelay() (or another start) ran while the offer was being set up: don't leave this one advertising.
  if (gen !== mine || advertising !== turn) { next.stop(); return; }
  offer = next;
}

/**
 * The host's room `room` is online: offer it nearby too, for phones that have no internet. Does nothing on the
 * website, on an iPhone, when the player declined the permission, or with the radios off.
 */
export function relayRoomNearby(scope: string, room: string, load: IoLoader, options: Record<string, unknown> = {}): Promise<void> {
  const k = key(room);
  if (!k) return Promise.resolve();
  if (relayRoom === k && offer) return Promise.resolve();
  loader = load;
  ioOpts = options;
  const mine = ++gen;
  starting = (async () => {
    if (transport === undefined) transport = nearbyTransport(scope);
    const t = transport;
    // The permission dialog can take a while: the host may have left (stopRelay) or moved on meanwhile.
    if (!t || !(await readyForRelay(t)) || gen !== mine) return;
    if (relayRoom !== k) { aliases = []; anyPhone = false; startedAt = Date.now(); }
    relayRoom = k;
    await advertise();
  })().catch(() => undefined).finally(() => { starting = null; });
  return starting;
}

/** The relayed room was renamed: offer it under the new name, the old ones as aliases (phones that missed it). */
export async function relayRoomRenamed(next: string): Promise<void> {
  if (starting) await starting;
  const k = key(next);
  if (!relayRoom || !k || k === relayRoom) return;
  // Right after the room opened and before any phone came in, a new name is the server's free name (the asked-for
  // one was taken by someone else's room): don't keep offering the taken name. A later rename keeps the old name.
  const serverPicked = !anyPhone && Date.now() - startedAt < createGraceMs;
  aliases = serverPicked ? aliases.filter((a) => a !== k) : [relayRoom, ...aliases.filter((a) => a !== k && a !== relayRoom)].slice(0, 2);
  relayRoom = k;
  // A moment for the rename to reach the relayed phones before their links drop (they redial by the new name).
  await new Promise((r) => setTimeout(r, 800));
  if (relayRoom === k) await advertise();
}

/** Stop offering the online room nearby (leaving the room, a new game, the page closing). */
export function stopRelay(): void {
  gen++;
  offer?.stop();
  offer = null;
  for (const l of [...links]) l.close();
  links.clear();
  relayRoom = '';
  aliases = [];
  anyPhone = false;
}

/** True while this device relays its online room to nearby phones. */
export const relayingNearby = (): boolean => !!offer && !!relayRoom;

/** For tests: forget the cached transport. */
export function _resetRelayForTests(t?: NearbyTransport | null, graceMs = 5000): void {
  stopRelay();
  transport = t;
  createGraceMs = graceMs;
}
