/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * A Socket.IO client socket that costs nothing until it is used, and lets go of the server when nobody is looking.
 *
 *   import type { Socket } from 'socket.io-client';
 *   const socket = createLazySocket<Socket>(() => import('socket.io-client'), { transports: ['websocket'] });
 *
 *  - Lazy: socket.io-client (~40 KB) is only downloaded on the first `connect()`, so the landing screen loads
 *    less. Until then on/off/once/emit/io.on/io.off are recorded and replayed on the real socket.
 *    The app passes the import itself, so apps without socket.io-client never bundle it.
 *  - Hidden tab: after `hiddenDisconnectMs` (default 5 min) hidden, the socket disconnects (an open websocket keeps
 *    a Cloud Run instance up and billed). When the tab is visible again it reconnects, and the app's own 'connect'
 *    handler rejoins by token as after any reconnect.
 *  - Idle room: the server's idle sweep (server-kit/idle-sockets) sends 'idle-disconnect' before it closes a quiet
 *    room; the socket then reconnects on the next tap/key, or when the tab is shown again.
 *  - Reconnects made here fire the app's 'connect' listeners and also `socket.io` 'reconnect' listeners, so apps
 *    that rejoin on either keep working. Messages queued while suspended are dropped (the app re-sends its state
 *    on rejoin), so hours of stale state never flood the room.
 *  - `connect()` / `disconnect()` from the app always win: disconnect() stops any automatic resume.
 *  - Automated browsers (navigator.webdriver) add `mgTest=1` to the handshake, so the server's idle sweep lets go
 *    of them after 2 minutes.
 *  - Mobile data (phones join over the internet, no shared Wi-Fi needed):
 *    · `transports: ['websocket']` (what every app passes) becomes websocket first, then HTTP long-polling when a
 *      websocket can't be opened (some mobile carriers, captive or office Wi-Fi block or time out websockets):
 *      `transports: ['websocket', 'polling'], tryAllTransports: true`. A good network still uses only the websocket.
 *      Needs Cloud Run session affinity with more than one instance (the multiplayer games have it, max 1 instance).
 *      `{ pollingFallback: false }` keeps websocket only.
 *    · When the network comes back (`online`) or the tab is shown while the socket is down and waiting out its
 *      reconnect backoff, it tries again at once (a fresh attempt: the app's 'connect' and 'reconnect' listeners
 *      fire and it rejoins by token; messages queued meanwhile, like a join, are still sent).
 *    · Socket.IO's own defaults stay: 20 s connect timeout, reconnect forever with 1–5 s randomized backoff. The
 *      server keeps a seat for its grace period (each game's rooms: about 2 min), so a brief drop keeps the seat.
 *  - Refused by the server (a handshake middleware said no: idle-sockets' "too-many-connections" when a whole venue
 *    shares one address, or a server that is shutting down): Socket.IO gives up for good after that (`active` turns
 *    false) and the phone sat there forever. Here it tries again by itself after 5 s, then 10, 20 and every 30 s
 *    (randomized), and at once when the network comes back or the tab is shown; the app's 'connect' and
 *    'reconnect' listeners fire as after any reconnect (round 11, the 100-phone Bingo game).
 *  - socket.io-client failed to load (a flaky network on the first connect, a deploy swapping the bundle): it tries
 *    again by itself after 2 s, doubling to 30 s, and at once when the network is back or the tab is shown, while
 *    the app still wants the connection. (`active` already said true, so apps never called connect() again and the
 *    phone waited for ever; 2026-12-24.)
 *  - Offline sends (round 12, Covert's host offline 20+ s): what the app sends while the socket is down keeps only the
 *    latest of each event without an ack (a timer tick or a game state sent every second: 60 of them otherwise), at
 *    most 32, and those go out after the app's own 'connect' handlers have asked for the room back, not before. On
 *    reconnect they used to flush first, counted against the server's flood limit ("Too many taps") and reached it
 *    from a socket that was not the host yet. Sends with an ack (a join) are all kept, in order. Round 13: one the
 *    app sends again once the link is back (its rejoin re-sending the state) replaces the held copy (an older state
 *    used to arrive after the fresh one), and one older than `offlineSendMaxAgeMs` (5 min) is dropped: a phone that
 *    slept with a tap or a state in the buffer doesn't act on a game that moved on long ago.
 *  - Half-open links (liveLink.ts): a probe on connect, when the tab is shown or the network is back, and every
 *    `linkCheckMs` (default 5 s) while connected and visible; a link that answered before and doesn't answer within
 *    6 s is replaced (the app's 'connect' handler rejoins), instead of ~20 s of lost messages. Servers without the
 *    kit's ping answer never trigger it. `{ linkCheckMs: 0 }` turns it off.
 */

import { isAutomatedBrowser } from './testMode';
import { createLinkCheck } from './liveLink';

type Listener = (...args: any[]) => void;

interface RealSocket {
  connected: boolean;
  active: boolean;
  id?: string;
  sendBuffer?: unknown[];
  io: { on(ev: string, fn: Listener): unknown; off(ev: string, fn?: Listener): unknown; emit?(ev: string, ...a: unknown[]): unknown };
  on(ev: string, fn: Listener): unknown;
  off(ev?: string, fn?: Listener): unknown;
  once(ev: string, fn: Listener): unknown;
  emit(ev: string, ...args: unknown[]): unknown;
  timeout(ms: number): { emit(ev: string, ...args: unknown[]): unknown };
  connect(): unknown;
  disconnect(): unknown;
}

export interface LazySocketOptions {
  /** Disconnect after the tab has been hidden this long (default 5 min; 0 = never). */
  hiddenDisconnectMs?: number;
  /** Websocket-only apps fall back to HTTP long-polling when a websocket can't be opened (default true). */
  pollingFallback?: boolean;
  /** First wait before trying again after the server refused the connection (default 5000 ms; doubles to 30 s; 0 = never). */
  refusedRetryMs?: number;
  /** Link probe interval while connected and visible (default 5000 ms; 0 = no link check at all). */
  linkCheckMs?: number;
  /** A probe unanswered this long means the link is dead (default 6000 ms). */
  linkAckMs?: number;
  /** First wait before loading socket.io-client again after it failed to load (default 2000 ms; doubles to 30 s). */
  loadRetryMs?: number;
  /**
   * An offline send without an ack older than this when the link is back is dropped (default 5 min, like a hidden
   * tab's suspension, which drops everything): a tap or a state from a phone that slept for an hour is not news.
   */
  offlineSendMaxAgeMs?: number;
}

/** The wait before refused attempt `n` (0-based): base, 2×, 4×… capped at 30 s (never below base), ±25 %. */
export function refusedRetryDelay(n: number, base = 5000, rand: () => number = Math.random): number {
  const ms = Math.max(base, Math.min(30_000, base * 2 ** Math.max(0, n)));
  return Math.round(ms * (0.75 + rand() * 0.5));
}

/**
 * The Socket.IO options actually used: `transports: ['websocket']` alone gets the long-polling fallback (websocket is
 * still tried first). Anything else the app passes is kept as is.
 */
export function withTransportFallback(ioOptions: Record<string, unknown>, pollingFallback = true): Record<string, unknown> {
  const t = ioOptions.transports;
  const wsOnly = Array.isArray(t) && t.length === 1 && t[0] === 'websocket';
  if (!pollingFallback || !wsOnly) return ioOptions;
  return { ...ioOptions, transports: ['websocket', 'polling'], tryAllTransports: true };
}

/** Offline sends kept without an ack (the latest of each event). */
export const OFFLINE_KEEP = 32;

type BufferedPacket = { data?: unknown; id?: unknown };
const eventName = (p: unknown): string | null => {
  const d = (p as BufferedPacket | null)?.data;
  return p && typeof p === 'object' && Array.isArray(d) && typeof d[0] === 'string' && (p as BufferedPacket).id === undefined ? d[0] : null;
};
/**
 * Socket.IO's send buffer, in place: of the packets without an ack, the latest of each event (at most `keep`, the
 * newest); packets with an ack, and anything that isn't an event packet, all stay, in order.
 */
export function compactSendBuffer(buf: unknown[], keep = OFFLINE_KEEP): void {
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (let i = buf.length - 1; i >= 0; i--) {
    const p = buf[i];
    const ev = eventName(p);
    if (ev === null) { out.push(p); continue; }
    if (seen.has(ev) || seen.size >= keep) continue;
    seen.add(ev);
    out.push(p);
  }
  if (out.length !== buf.length) buf.splice(0, buf.length, ...out.reverse());
}

export const IDLE_DISCONNECT_EVENT = 'idle-disconnect';

type Op = (s: RealSocket) => void;
/** A queued call; listener registrations carry their key so a later `off` can cancel them before loading. */
interface Pending { op: Op; key?: { kind: 'on' | 'io'; ev: string; fn: Listener } }

export function createLazySocket<S>(
  load: () => Promise<{ io: (opts?: any) => S }>,
  ioOptions: Record<string, unknown> = {},
  opts: LazySocketOptions = {},
): S {
  const hiddenMs = opts.hiddenDisconnectMs ?? 5 * 60_000;
  let real: RealSocket | null = null;
  let loading: Promise<RealSocket> | null = null;
  const pending: Pending[] = [];
  let wantConnected = false; // the app asked to be connected and hasn't asked to disconnect since
  let suspended = false; // disconnected by this helper (hidden tab / idle room): resume when it makes sense
  let resuming = false;
  let hiddenTimer: ReturnType<typeof setTimeout> | undefined;
  const refusedBase = opts.refusedRetryMs ?? 5000;
  let refusedTimer: ReturnType<typeof setTimeout> | undefined;
  let refusedTries = 0;
  const managerReconnect = new Set<Listener>();
  const stopRefusedRetry = () => { clearTimeout(refusedTimer); refusedTimer = undefined; };
  const loadBase = opts.loadRetryMs ?? 2000;
  let loadTimer: ReturnType<typeof setTimeout> | undefined;
  let loadTries = 0;
  const linkEvery = opts.linkCheckMs ?? 5000;
  let linkTimer: ReturnType<typeof setInterval> | undefined;
  let link: ReturnType<typeof createLinkCheck> | null = null;
  const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
  const maxAgeMs = opts.offlineSendMaxAgeMs ?? 5 * 60_000;
  /** When each offline packet was sent (Date.now: a device that slept counts the time it slept). */
  const sentAt = new WeakMap<object, number>();
  /** Offline sends without an ack, taken out of Socket.IO's buffer as the connection opens: sent after 'connect'. */
  let held: { data: unknown[]; at: number }[] = [];
  const holdBuffered = (s: RealSocket) => {
    if (!s.sendBuffer?.length) return;
    compactSendBuffer(s.sendBuffer);
    const keep: unknown[] = [];
    const now = Date.now();
    for (const p of s.sendBuffer) {
      if (eventName(p) === null) keep.push(p);
      else held.push({ data: (p as { data: unknown[] }).data, at: sentAt.get(p as object) ?? now });
    }
    s.sendBuffer.splice(0, s.sendBuffer.length, ...keep);
    // A connection that opened and was refused, then opened again: still the latest of each event.
    const byName = new Map<string, { data: unknown[]; at: number }>();
    for (const h of held) { byName.delete(h.data[0] as string); byName.set(h.data[0] as string, h); }
    held = [...byName.values()].slice(-OFFLINE_KEEP);
  };
  const sendHeld = () => {
    if (!held.length) return;
    const h = held;
    held = [];
    // After every 'connect' listener (the app's rejoin goes first): this listener was added before the app's.
    setTimeout(() => {
      if (!real?.connected) { held = [...h, ...held]; return; }
      const now = Date.now();
      for (const x of h) if (now - x.at <= maxAgeMs) real.emit(...(x.data as [string, ...unknown[]]));
    }, 0);
  };

  const run = (op: Op, key?: Pending['key']) => { if (real) op(real); else pending.push(key ? { op, key } : { op }); };
  /**
   * Before loading, `off(ev, fn)` just drops the matching queued `on`, so effect re-runs don't pile up;
   * `off(ev)` drops every queued `on` for that event and `off()` every queued `on`.
   */
  const cancelQueued = (kind: 'on' | 'io', ev: string | undefined, fn: Listener | undefined) => {
    for (let i = pending.length - 1; i >= 0; i--) {
      const k = pending[i]!.key;
      if (k && k.kind === kind && (ev === undefined || k.ev === ev) && (fn === undefined || k.fn === fn)) pending.splice(i, 1);
    }
  };
  /**
   * Socket.IO's emitter decides by argument count: off() removes everything, off(ev) every listener of ev,
   * off(ev, fn) one listener. Passing `undefined` explicitly would match nothing, so forward only what was given.
   */
  const offReal = (target: { off(ev?: string, fn?: Listener): unknown }, ev: string | undefined, fn: Listener | undefined) => {
    if (ev === undefined) target.off();
    else if (fn === undefined) target.off(ev);
    else target.off(ev, fn);
  };

  // The helper's own listeners. An app's `off('connect')` or `off()` (remove all) would drop them too, so
  // they are re-added after any such call (see api.off).
  const onIdle = () => { if (wantConnected) suspended = true; };
  /**
   * A connect_error after which Socket.IO stopped (`active` false: the server's middleware refused the handshake) is
   * tried again here while the app still wants the connection. Transport errors (active stays true) are Socket.IO's.
   */
  const onConnectError = () => {
    const s = real;
    if (!s || s.active || s.connected || !wantConnected || suspended || refusedBase <= 0 || refusedTimer) return;
    refusedTimer = setTimeout(() => {
      refusedTimer = undefined;
      if (!real || real.active || real.connected || !wantConnected || suspended) return;
      refusedTries++;
      resuming = true; // a fresh connection: fire the app's manager 'reconnect' listeners too
      real.connect();
    }, refusedRetryDelay(refusedTries, refusedBase));
  };
  const stopLinkTimer = () => { if (linkTimer) clearInterval(linkTimer); linkTimer = undefined; };
  const probe = () => { if (link && real?.connected && visible()) link.probe(); };
  const onDisconnect = () => stopLinkTimer();
  const onConnect = () => {
    sendHeld();
    refusedTries = 0;
    stopRefusedRetry();
    if (link) {
      probe();
      stopLinkTimer();
      linkTimer = setInterval(probe, linkEvery);
      (linkTimer as { unref?: () => void }).unref?.();
    }
    if (!resuming) return;
    resuming = false;
    // Apps that rejoin on the manager's 'reconnect' (fired only by automatic reconnection) hear it too.
    for (const fn of managerReconnect) { try { fn(0); } catch (e) { console.error(e); } }
  };
  const addInternal = (s: RealSocket) => {
    s.off(IDLE_DISCONNECT_EVENT, onIdle);
    s.off('connect', onConnect);
    s.off('connect_error', onConnectError);
    s.off('disconnect', onDisconnect);
    s.on(IDLE_DISCONNECT_EVENT, onIdle);
    s.on('connect', onConnect);
    s.on('connect_error', onConnectError);
    s.on('disconnect', onDisconnect);
  };

  const ensure = (): Promise<RealSocket> => {
    if (real) return Promise.resolve(real);
    loading ??= load().then((m) => {
      // Test browsers say so in the handshake: the server drops their idle sockets after 2 min, not 15.
      const query = isAutomatedBrowser() ? { ...((ioOptions.query as Record<string, string>) || {}), mgTest: '1' } : ioOptions.query;
      const s = m.io({ ...withTransportFallback(ioOptions, opts.pollingFallback ?? true), ...(query ? { query } : {}), autoConnect: false }) as unknown as RealSocket;
      addInternal(s);
      // The Manager's 'open' comes before the server's CONNECT answer, when Socket.IO would flush its buffer.
      s.io.on('open', () => holdBuffered(s));
      real = s;
      loadTries = 0;
      if (linkEvery > 0) {
        // A dead link is replaced like a kick: a fresh connection, the app's 'connect' and 'reconnect' listeners fire.
        link = createLinkCheck(s, { ackMs: opts.linkAckMs ?? 6000, replace: () => { if (!real || !wantConnected) return; resuming = true; real.disconnect(); real.connect(); } });
      }
      for (const p of pending.splice(0)) p.op(s);
      return s;
    }).catch((e) => { loading = null; throw e; });
    return loading;
  };

  const resume = (): boolean => {
    if (!suspended || !wantConnected) return false;
    suspended = false;
    resuming = true;
    run((s) => {
      if (s.sendBuffer) s.sendBuffer.length = 0;
      held = [];
      if (!s.active) s.connect();
    });
    return true;
  };

  /**
   * The app wants a connection, the socket is down and Socket.IO is waiting out its reconnect backoff: try now (the
   * network just came back, or the player is looking again). disconnect() on a socket that isn't connected fires no
   * 'disconnect' event; it only cancels the pending attempt, and connect() opens a fresh one. Queued messages stay.
   */
  /** socket.io-client didn't load: try again (2 s, doubling to 30 s) while the app still wants the connection. */
  const loadAgain = (now = false) => {
    if (real || !wantConnected || suspended) return;
    if (now && typeof navigator !== 'undefined' && navigator.onLine === false) return; // 'online' tries again
    if (now) { clearTimeout(loadTimer); loadTimer = undefined; }
    if (loadTimer || loading) return;
    loadTimer = setTimeout(() => {
      loadTimer = undefined;
      if (real || !wantConnected || suspended) return;
      loadTries++;
      ensure().then((s) => { if (wantConnected && !suspended && !s.active) s.connect(); }).catch(() => loadAgain());
    }, now ? 0 : refusedRetryDelay(loadTries, loadBase));
  };
  const kick = () => {
    if (!real) { loadAgain(true); return; }
    if (!wantConnected || suspended) return;
    // Connected, but maybe half-open after a network change: check it now.
    if (real.connected) { probe(); return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!real.active) {
      // Refused earlier and waiting to try again: try now (the network came back, or the player is looking).
      if (!refusedTimer) return;
      stopRefusedRetry();
      resuming = true;
      real.connect();
      return;
    }
    resuming = true; // a fresh connection: fire the app's manager 'reconnect' listeners too
    real.disconnect();
    real.connect();
  };

  const suspend = () => {
    if (!real || !real.active || !wantConnected) return;
    suspended = true;
    real.disconnect();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      clearTimeout(hiddenTimer);
      if (document.visibilityState === 'hidden') {
        if (hiddenMs > 0) hiddenTimer = setTimeout(suspend, hiddenMs);
      } else {
        if (!resume()) kick();
      }
    });
    window.addEventListener('online', kick);
    const onInput = () => { if (suspended && document.visibilityState === 'visible') resume(); };
    window.addEventListener('pointerdown', onInput, { passive: true });
    window.addEventListener('keydown', onInput);
  }

  const api = {
    get connected() { return real?.connected ?? false; },
    get active() { return real ? real.active : wantConnected && !suspended; },
    get id() { return real?.id; },
    io: {
      on(ev: string, fn: Listener) { if (ev === 'reconnect') managerReconnect.add(fn); run((s) => s.io.on(ev, fn), { kind: 'io', ev, fn }); return api.io; },
      off(ev: string, fn?: Listener) {
        if (ev === 'reconnect') { if (fn) managerReconnect.delete(fn); else managerReconnect.clear(); }
        if (real) offReal(real.io, ev, fn); else cancelQueued('io', ev, fn);
        return api.io;
      },
    },
    on(ev: string, fn: Listener) { run((s) => s.on(ev, fn), { kind: 'on', ev, fn }); return api; },
    off(ev?: string, fn?: Listener) {
      if (!real) { cancelQueued('on', ev, fn); return api; }
      offReal(real, ev, fn);
      // off() / off('connect') / off('connect_error') / off('idle-disconnect') also removed the helper's own listeners: put them back.
      if (fn === undefined && (ev === undefined || ev === 'connect' || ev === 'connect_error' || ev === IDLE_DISCONNECT_EVENT)) addInternal(real);
      return api;
    },
    // Keyed like on(): an off(ev, fn) before the client loads drops a queued once too (a React cleanup).
    once(ev: string, fn: Listener) { run((s) => s.once(ev, fn), { kind: 'on', ev, fn }); return api; },
    emit(ev: string, ...args: unknown[]) {
      run((s) => {
        // Sent on a live link (the app's rejoin re-sending its state): a held offline copy of the same event is older.
        if (s.connected && held.length && typeof args[args.length - 1] !== 'function') held = held.filter((h) => h.data[0] !== ev);
        s.emit(ev, ...args);
        const b = s.sendBuffer;
        if (b?.length) { const p = b[b.length - 1]; if (p && typeof p === 'object' && !sentAt.has(p)) sentAt.set(p, Date.now()); }
        if (b && b.length > 1) compactSendBuffer(b);
      });
      return api;
    },
    timeout(ms: number) { return { emit: (ev: string, ...args: unknown[]) => { run((s) => s.timeout(ms).emit(ev, ...args)); return api; } }; },
    connect() {
      wantConnected = true;
      suspended = false;
      stopRefusedRetry();
      // Only if still wanted when the client has loaded: a disconnect() in the meantime (canReachServer gave up after
      // 3 s on a slow network and the game went local) left a connected socket with no listeners until the idle sweep.
      ensure().then((s) => { if (wantConnected && !suspended && !s.active) s.connect(); }).catch((e) => { console.error('socket.io-client failed to load', e); loadAgain(); });
      return api;
    },
    disconnect() {
      wantConnected = false;
      suspended = false;
      resuming = false;
      stopRefusedRetry();
      stopLinkTimer();
      clearTimeout(loadTimer);
      loadTimer = undefined;
      refusedTries = 0;
      run((s) => s.disconnect());
      return api;
    },
  };
  return api as unknown as S;
}
