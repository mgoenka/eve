/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Phone-to-phone links for rooms with no internet (docs/nearby-play.md). A NearbyTransport lets the host's device
 * offer a room and phones find it by its room code; each connection becomes a localRoom Link.
 *
 *  - Android app: Google Nearby Connections through the shell (window.MGNativeShell.nearby, MGNearby.java):
 *    Bluetooth first, then the phones' own Wi-Fi radios; no router, SIM or internet. Works in airplane mode with
 *    Bluetooth on.
 *  - Tests and development: a BroadcastChannel between tabs of one browser (`?nearbyDev=1`), same frames.
 *  - Anything else (a browser, an iPhone): none; the game stays online-only.
 */
import { nameKey, roomCodeKey } from './names';
import type { Link } from './localRoom';

export interface NearbyRoomOffer {
  stop(): void;
}

export interface NearbyOfferOptions {
  /**
   * The room's earlier names (lowercase, newest first, at most 2): a phone that missed a rename still finds the room
   * by its old name (the room code then redirects the old name to the new one). Ignored by Android apps from before
   * release 3.18.
   */
  aliases?: string[];
}

/** A nearby room found by browse(): its room code only. */
export interface NearbyRoomSeen {
  code: string;
}

export interface NearbyBrowse {
  /** Stop looking now (the timeout stops it by itself). */
  stop(): void;
}

export interface NearbyBrowseOptions {
  /** How long to look (ms, default 8000, 1000 to 30000). */
  timeoutMs?: number;
}

export interface NearbyTransport {
  readonly kind: 'native' | 'dev';
  /** Ask for what nearby play needs (the Nearby devices permission, Bluetooth on). False if the player said no. */
  prepare(): Promise<boolean>;
  /** What nearby play has right now, without asking for anything (native only). */
  status?(): Promise<{ available: boolean; permission: 'granted' | 'denied' | 'prompt'; radios: boolean }>;
  /** Offer `room` (lowercase room code) to nearby phones; each phone that connects arrives as a Link. */
  offer(room: string, onPeer: (link: Link) => void, opts?: NearbyOfferOptions): Promise<NearbyRoomOffer>;
  /** Find `room` nearby and connect to it: a Link, or null when it wasn't found within `timeoutMs`. */
  find(room: string, timeoutMs: number): Promise<Link | null>;
  /**
   * List the rooms nearby hosts of this app offer ("Join an open room", docs/open-rooms.md): `onRooms` gets the
   * whole list each time it changes (room codes only), until `timeoutMs` or stop(). Never asks for a permission or
   * turns a radio on. Absent where the shell can't (Android apps from before the browse bridge, the web).
   */
  browse?(onRooms: (rooms: NearbyRoomSeen[]) => void, opts?: NearbyBrowseOptions): NearbyBrowse;
}

const BROWSE_DEFAULT_MS = 8000;
const browseMs = (ms: number | undefined) => Math.max(1000, Math.min(30_000, Math.round(Number(ms) || BROWSE_DEFAULT_MS)));
/** A room code from a nearby advertisement, or '' when it isn't one (another app's or a broken name). */
const seenCode = (raw: unknown): string => {
  const k = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return k && k === roomCodeKey(k) ? k : '';
};

type Listener<T> = (v: T) => void;

/** A Link built from send/close functions, fed by deliver()/closed(). */
function makeLink(send: (d: string) => void, close: () => void): Link & { deliver(d: string): void; closed(): void } {
  const msg: Listener<string>[] = [];
  const cls: Array<() => void> = [];
  let open = true;
  return {
    send(d) { if (open) send(d); },
    onMessage(fn) { msg.push(fn); },
    onClose(fn) { cls.push(fn); },
    close() { if (!open) return; open = false; close(); for (const fn of cls) fn(); },
    deliver(d) { if (open) for (const fn of msg) fn(d); },
    closed() { if (!open) return; open = false; for (const fn of cls) fn(); },
  };
}

/**
 * The Android shell drops a message over 512 KB of UTF-8 (MGNearby MAX_MESSAGE, error `too_large`), so a big room
 * state never reached the phones. The native links send such a message in parts of at most NEARBY_PART_CHARS
 * characters (≤ 360 KB of UTF-8) and join them again on the other side. A part starts with a NUL, so an older page
 * that doesn't know parts drops it like any frame that isn't JSON (no worse than the shell dropping the message).
 */
export const NEARBY_PART_CHARS = 120_000;
/** Parts of one message at most (≈ 7.6 million characters). */
export const NEARBY_MAX_PARTS = 64;
const PART_TAG = '\u0000mgp:';
/** Unfinished messages kept per link: an older one is dropped when a fifth starts (a part that never came). */
const MAX_OPEN_PARTS = 4;

/** `data` as the messages to send: itself when small, else its parts in order ([] when even the parts are too many). */
export function splitNearbyMessage(data: string): string[] {
  if (data.length <= NEARBY_PART_CHARS) return [data];
  const pieces: string[] = [];
  for (let at = 0; at < data.length;) {
    let end = Math.min(data.length, at + NEARBY_PART_CHARS);
    // Never cut between the two halves of an emoji (a surrogate pair).
    if (end < data.length) { const c = data.charCodeAt(end - 1); if (c >= 0xd800 && c <= 0xdbff) end -= 1; }
    pieces.push(data.slice(at, end));
    at = end;
  }
  if (pieces.length > NEARBY_MAX_PARTS) {
    console.warn(`[nearby] a ${data.length}-character message is too big to send nearby`);
    return [];
  }
  const id = randomId();
  return pieces.map((p, i) => `${PART_TAG}${id}:${i}:${pieces.length}:${p}`);
}

/** Joins parts back into whole messages, per link: whole messages pass straight through; null while a message is incomplete. */
export function nearbyJoiner(): (data: string) => string | null {
  const open = new Map<string, { n: number; got: number; parts: (string | undefined)[] }>();
  return (data) => {
    if (!data.startsWith(PART_TAG)) return data;
    const m = /^(\w{1,24}):(\d{1,3}):(\d{1,3}):/.exec(data.slice(PART_TAG.length));
    if (!m) return null;
    const id = m[1]!, i = Number(m[2]), n = Number(m[3]);
    const body = data.slice(PART_TAG.length + m[0].length);
    if (n < 2 || n > NEARBY_MAX_PARTS || i >= n || body.length > NEARBY_PART_CHARS) return null;
    let msg = open.get(id);
    if (!msg) {
      if (open.size >= MAX_OPEN_PARTS) open.delete(open.keys().next().value!);
      msg = { n, got: 0, parts: new Array<string | undefined>(n) };
      open.set(id, msg);
    }
    if (msg.n !== n || msg.parts[i] !== undefined) return null;
    msg.parts[i] = body;
    msg.got += 1;
    if (msg.got < n) return null;
    open.delete(id);
    return msg.parts.join('');
  };
}

const randomId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** Messages on the dev channel. */
type DevMsg =
  | { k: 'find'; room: string; from: string }
  | { k: 'offer'; room: string; host: string; to?: string }
  | { k: 'open'; room: string; to: string; from: string }
  | { k: 'msg'; to: string; from: string; d: string }
  | { k: 'close'; to: string; from: string }
  | { k: 'browse'; from: string }
  | { k: 'gone'; room: string; host: string };

/** Nearby between tabs of one browser (BroadcastChannel), for tests and development. */
export function devNearbyTransport(scope: string): NearbyTransport | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const name = `mg-nearby:${scope}`;
  return {
    kind: 'dev',
    async prepare() { return true; },
    async offer(room, onPeer, opts) {
      room = nameKey(room); // rooms match whatever the case (the shell compares names exactly)
      const ch = new BroadcastChannel(name);
      const me = randomId();
      const peers = new Map<string, ReturnType<typeof makeLink>>();
      const names = new Set([room, ...cleanAliases(room, opts?.aliases)]);
      ch.onmessage = (e: MessageEvent<DevMsg>) => {
        const m = e.data;
        // A phone looking for an old name gets an offer under that name (it connects to it as asked).
        if (m.k === 'find' && names.has(m.room)) ch.postMessage({ k: 'offer', room: m.room, host: me, to: m.from } satisfies DevMsg);
        // A phone listing nearby rooms gets the current name only.
        else if (m.k === 'browse') ch.postMessage({ k: 'offer', room, host: me, to: m.from } satisfies DevMsg);
        else if (m.k === 'open' && m.to === me && names.has(m.room) && !peers.has(m.from)) {
          const peer = m.from;
          const link = makeLink((d) => ch.postMessage({ k: 'msg', to: peer, from: me, d } satisfies DevMsg), () => { peers.delete(peer); ch.postMessage({ k: 'close', to: peer, from: me } satisfies DevMsg); });
          peers.set(peer, link);
          onPeer(link);
        } else if (m.k === 'msg' && m.to === me) peers.get(m.from)?.deliver(m.d);
        else if (m.k === 'close' && m.to === me) { peers.get(m.from)?.closed(); peers.delete(m.from); }
      };
      ch.postMessage({ k: 'offer', room, host: me } satisfies DevMsg);
      return { stop() { for (const l of [...peers.values()]) l.close(); ch.postMessage({ k: 'gone', room, host: me } satisfies DevMsg); ch.close(); } };
    },
    find(room, timeoutMs) {
      room = nameKey(room); // rooms match whatever the case (the shell compares names exactly)
      return new Promise((resolve) => {
        const ch = new BroadcastChannel(name);
        const me = randomId();
        let link: ReturnType<typeof makeLink> | null = null;
        let host = '';
        const timer = setTimeout(() => { if (!link) { ch.close(); resolve(null); } }, timeoutMs);
        ch.onmessage = (e: MessageEvent<DevMsg>) => {
          const m = e.data;
          if (!link && m.k === 'offer' && m.room === room && (!m.to || m.to === me)) {
            clearTimeout(timer);
            host = m.host;
            link = makeLink((d) => ch.postMessage({ k: 'msg', to: host, from: me, d } satisfies DevMsg), () => { ch.postMessage({ k: 'close', to: host, from: me } satisfies DevMsg); setTimeout(() => ch.close(), 0); });
            link.onClose(() => setTimeout(() => ch.close(), 0));
            ch.postMessage({ k: 'open', room, to: host, from: me } satisfies DevMsg);
            resolve(link);
          } else if (link && m.k === 'msg' && m.to === me && m.from === host) link.deliver(m.d);
          else if (link && m.k === 'close' && m.to === me && m.from === host) link.closed();
        };
        ch.postMessage({ k: 'find', room, from: me } satisfies DevMsg);
      });
    },
    browse(onRooms, opts) {
      const ch = new BroadcastChannel(name);
      const me = randomId();
      const hosts = new Map<string, string>(); // host id → room
      let done = false;
      const report = () => onRooms([...new Set(hosts.values())].map((code) => ({ code })));
      const finish = () => { if (done) return; done = true; clearTimeout(timer); ch.close(); };
      const timer = setTimeout(finish, browseMs(opts?.timeoutMs));
      ch.onmessage = (e: MessageEvent<DevMsg>) => {
        const m = e.data;
        if (done) return;
        if (m.k === 'offer' && (!m.to || m.to === me)) {
          const code = seenCode(m.room);
          if (code && hosts.get(m.host) !== code) { hosts.set(m.host, code); report(); }
        } else if (m.k === 'gone' && hosts.delete(m.host)) report();
      };
      ch.postMessage({ k: 'browse', from: me } satisfies DevMsg);
      return { stop: finish };
    },
  };
}

/** The Android shell's Nearby bridge (MGNearby.java via native-shell.js). */
interface NativeNearby {
  status(): Promise<{ available: boolean; permission: 'granted' | 'denied' | 'prompt'; radios: boolean }>;
  request(): Promise<{ granted: boolean; radios: boolean }>;
  host(opts: { room: string; aliases?: string[] }): Promise<void>;
  discover(opts: { room: string }): Promise<void>;
  join(opts: { endpointId: string; room: string }): Promise<void>;
  send(endpointId: string, data: string): Promise<void>;
  drop(endpointId: string): Promise<void>;
  stop(): Promise<void>;
  /** List nearby hosts of this app (seen / gone / browse_done events); shells with the browse bridge only. */
  browse?(opts: { timeoutMs: number }): Promise<void>;
  /** End a browse early (does nothing while hosting or joining). */
  browseStop?(): Promise<void>;
}
/** detail of the window 'mg-nearby' event the shell dispatches. */
interface NearbyEvent { type: 'found' | 'lost' | 'connected' | 'disconnected' | 'message' | 'error' | 'seen' | 'gone' | 'browse_done'; endpointId?: string; room?: string; data?: string; message?: string }

function nativeBridge(): NativeNearby | null {
  if (typeof window === 'undefined') return null;
  const n = (window as unknown as { MGNativeShell?: { nearby?: NativeNearby } }).MGNativeShell?.nearby;
  return n && typeof n.host === 'function' ? n : null;
}

function onNearby(fn: (e: NearbyEvent) => void): () => void {
  const h = (ev: Event) => { const d = (ev as CustomEvent<NearbyEvent>).detail; if (d && typeof d.type === 'string') fn(d); };
  window.addEventListener('mg-nearby', h);
  return () => window.removeEventListener('mg-nearby', h);
}

/**
 * The shell holds one room at a time: only the newest offer may stop it (an overtaken one just lets go). Shared by
 * every native transport on the page (the relay and the offline room each make their own), since there is one shell.
 */
let latestNativeOffer = 0;

/** Nearby Connections in the Android app. One room at a time (host or phone). */
export function nativeNearbyTransport(): NearbyTransport | null {
  const n = nativeBridge();
  if (!n) return null;
  return {
    kind: 'native',
    async prepare() {
      try {
        const s = await n.status();
        if (!s.available) return false;
        if (s.permission === 'granted' && s.radios) return true;
        const r = await n.request();
        return r.granted && r.radios;
      } catch {
        return false;
      }
    },
    status() {
      return n.status().catch(() => ({ available: false, permission: 'denied' as const, radios: false }));
    },
    async offer(room, onPeer, opts) {
      room = nameKey(room); // rooms match whatever the case (the shell compares names exactly)
      const mine = ++latestNativeOffer;
      const peers = new Map<string, ReturnType<typeof makeLink>>();
      const joiners = new Map<string, (d: string) => string | null>();
      const off = onNearby((e) => {
        if (!e.endpointId) return;
        if (e.type === 'connected' && e.room === room && !peers.has(e.endpointId)) {
          const id = e.endpointId;
          const link = makeLink((d) => { for (const p of splitNearbyMessage(d)) void n.send(id, p); }, () => { peers.delete(id); joiners.delete(id); void n.drop(id); });
          peers.set(id, link);
          joiners.set(id, nearbyJoiner());
          onPeer(link);
        } else if (e.type === 'message' && typeof e.data === 'string') {
          const whole = joiners.get(e.endpointId)?.(e.data);
          if (whole != null) peers.get(e.endpointId)?.deliver(whole);
        } else if (e.type === 'disconnected') { peers.get(e.endpointId)?.closed(); peers.delete(e.endpointId); joiners.delete(e.endpointId); }
      });
      // A host() that fails (radios off, permission refused) leaves no listener behind: each failed relay start used
      // to keep one, and a later 'connected' for that room built a link nobody owned.
      try { await n.host({ room, aliases: cleanAliases(room, opts?.aliases) }); } catch (e) { off(); throw e; }
      return { stop() { off(); for (const l of [...peers.values()]) l.closed(); peers.clear(); joiners.clear(); if (latestNativeOffer === mine) void n.stop(); } };
    },
    find(room, timeoutMs) {
      room = nameKey(room); // rooms match whatever the case (the shell compares names exactly)
      return new Promise((resolve) => {
        let link: ReturnType<typeof makeLink> | null = null;
        let target = '';
        let settled = false;
        const join = nearbyJoiner();
        let retry: ReturnType<typeof setTimeout> | undefined;
        const finish = (v: Link | null) => { if (settled) return; settled = true; clearTimeout(timer); clearTimeout(retry); if (!v) { off(); void n.stop(); } resolve(v); };
        const timer = setTimeout(() => finish(null), timeoutMs);
        // A connect request stops discovery; when it fails or is refused, look again. Shells from 3.19 restart
        // discovery themselves after ~1 s (a 'found' then arrives first); older ones never do, so without this the
        // phone waited out the whole timeout. Not sooner: discover() drops a connection the shell is making.
        const lookAgain = () => {
          target = '';
          clearTimeout(retry);
          retry = setTimeout(() => { if (!settled && !target) void n.discover({ room }).catch(() => finish(null)); }, 4000);
        };
        const off = onNearby((e) => {
          if (e.type === 'found' && !target && e.room === room && e.endpointId) {
            target = e.endpointId;
            void n.join({ endpointId: target, room }).catch(lookAgain);
          } else if (e.type === 'connected' && e.endpointId === target && !link) {
            const id = target;
            link = makeLink((d) => { for (const p of splitNearbyMessage(d)) void n.send(id, p); }, () => { off(); void n.drop(id); void n.stop(); });
            finish(link);
          } else if (e.type === 'message' && e.endpointId === target && typeof e.data === 'string') {
            const whole = join(e.data);
            if (whole != null) link?.deliver(whole);
          }
          else if (e.type === 'disconnected' && e.endpointId === target) { if (link) { off(); link.closed(); } else lookAgain(); }
          // Discovery couldn't start (radios off, permission gone): no point waiting out the timeout.
          else if (e.type === 'error' && e.message === 'discover_failed' && !link) finish(null);
        });
        void n.discover({ room }).catch(() => finish(null));
      });
    },
    ...(typeof n.browse === 'function' ? { browse: (onRooms: (rooms: NearbyRoomSeen[]) => void, opts?: NearbyBrowseOptions) => nativeBrowse(n, onRooms, opts) } : {}),
  };
}

/**
 * The shell's browse (MGNearby.browse): it discovers every host of this app and reports room codes as 'seen' /
 * 'gone', then 'browse_done' after the timeout. Hosting or joining stops it (the shell holds one role at a time),
 * and a browse never interrupts them ('error' busy). Only the shell's own end, or stop(), ends it here.
 */
/**
 * A browse stopped here still gets its end from the shell (browseStop answers with browse_done), and that event
 * arrives later, past any browse started right after (the list closed and opened, an effect re-run): that one must
 * not take it as its own end (it stopped listening at once and showed no rooms). Each stop owes one, for a few seconds.
 */
const owedDones: number[] = [];
const staleDone = new WeakSet<object>();
let owedOff: (() => void) | null = null;
function isStaleDone(e: NearbyEvent): boolean {
  if (staleDone.has(e)) return true;
  const now = Date.now();
  while (owedDones.length && owedDones[0]! < now) owedDones.shift();
  if (!owedDones.length) return false;
  owedDones.shift();
  staleDone.add(e);
  if (!owedDones.length) {
    owedOff?.();
    owedOff = null;
  }
  return true;
}
/** A stop owes a browse_done: taken here even when no browse listens (else the next browse's own end looks stale). */
function oweDone() {
  owedDones.push(Date.now() + 5000);
  owedOff ??= onNearby((e) => {
    if (e.type === 'browse_done') isStaleDone(e);
  });
}

function nativeBrowse(n: NativeNearby, onRooms: (rooms: NearbyRoomSeen[]) => void, opts?: NearbyBrowseOptions): NearbyBrowse {
  const ms = browseMs(opts?.timeoutMs);
  const rooms = new Set<string>();
  let done = false;
  const report = () => onRooms([...rooms].map((code) => ({ code })));
  const finish = (stopShell: boolean) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    off();
    if (stopShell && n.browseStop) {
      oweDone();
      void n.browseStop().catch(() => {});
    }
  };
  const off = onNearby((e) => {
    if (done) return;
    if (e.type === 'seen' || e.type === 'gone') {
      const code = seenCode(e.room);
      if (!code) return;
      if (e.type === 'seen' ? !rooms.has(code) && rooms.add(code) : rooms.delete(code)) report();
    } else if ((e.type === 'browse_done' && !isStaleDone(e)) || (e.type === 'error' && (e.message === 'browse_failed' || e.message === 'busy'))) finish(false);
  });
  // The shell ends a browse itself; this is the backstop if its end never arrives (a shell gone quiet).
  const timer = setTimeout(() => finish(true), ms + 1500);
  void n.browse!({ timeoutMs: ms }).catch(() => finish(false));
  return { stop: () => finish(true) };
}

/**
 * List the rooms nearby hosts of this app offer, with no internet needed (the Android app; `?nearbyDev=1` tabs in
 * development). `onRooms` gets the whole list each time it changes. Nothing happens — no call, no prompt — on the
 * web, in Android apps from before the browse bridge, or while the Nearby devices permission isn't granted or
 * Bluetooth is off. Returns a stop function.
 */
export function browseNearby(onRooms: (rooms: NearbyRoomSeen[]) => void, opts: NearbyBrowseOptions & { scope?: string } = {}): () => void {
  const t = nearbyTransport(opts.scope ?? 'room');
  if (!t?.browse) return () => {};
  let stopped = false;
  let b: NearbyBrowse | null = null;
  void (async () => {
    if (t.status) {
      const s = await t.status().catch(() => null);
      if (!s || !s.available || s.permission !== 'granted' || !s.radios) return;
    }
    if (!stopped) b = t.browse!(onRooms, opts);
  })();
  return () => { stopped = true; b?.stop(); };
}

/** Valid earlier names for an offer: lowercase room codes, not the room itself, no separators, at most 2. */
function cleanAliases(room: string, aliases: string[] | undefined): string[] {
  const out: string[] = [];
  for (const a of aliases ?? []) {
    const k = String(a).trim().toLowerCase();
    if (k && k !== room && k.length <= 40 && !/[|,]/.test(k) && !out.includes(k)) out.push(k);
  }
  return out.slice(0, 2);
}

/** The nearby transport this device has: the Android app's, the dev one with ?nearbyDev=1, else null. */
export function nearbyTransport(scope: string): NearbyTransport | null {
  return devNearbyOn() ? devNearbyTransport(scope) : nativeNearbyTransport();
}

/** True when this device can join a room nearby with no internet: the Android app's transport or ?nearbyDev=1 (no side effects). */
export function nearbyAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return devNearbyOn() || !!(window as unknown as { MGNativeShell?: { nearby?: unknown } }).MGNativeShell?.nearby;
}

/** ?nearbyDev=1 turns the dev transport on for this tab (kept in sessionStorage, so the game's own URL changes keep it). */
function devNearbyOn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('nearbyDev') === '1') sessionStorage.setItem('mgNearbyDev', '1');
    return sessionStorage.getItem('mgNearbyDev') === '1';
  } catch {
    return false;
  }
}
