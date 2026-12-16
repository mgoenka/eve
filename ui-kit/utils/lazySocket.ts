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
 */

import { isAutomatedBrowser } from './testMode';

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
  const managerReconnect = new Set<Listener>();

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
  const onConnect = () => {
    if (!resuming) return;
    resuming = false;
    // Apps that rejoin on the manager's 'reconnect' (fired only by automatic reconnection) hear it too.
    for (const fn of managerReconnect) { try { fn(0); } catch (e) { console.error(e); } }
  };
  const addInternal = (s: RealSocket) => {
    s.off(IDLE_DISCONNECT_EVENT, onIdle);
    s.off('connect', onConnect);
    s.on(IDLE_DISCONNECT_EVENT, onIdle);
    s.on('connect', onConnect);
  };

  const ensure = (): Promise<RealSocket> => {
    if (real) return Promise.resolve(real);
    loading ??= load().then((m) => {
      // Test browsers say so in the handshake: the server drops their idle sockets after 2 min, not 15.
      const query = isAutomatedBrowser() ? { ...((ioOptions.query as Record<string, string>) || {}), mgTest: '1' } : ioOptions.query;
      const s = m.io({ ...withTransportFallback(ioOptions, opts.pollingFallback ?? true), ...(query ? { query } : {}), autoConnect: false }) as unknown as RealSocket;
      addInternal(s);
      real = s;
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
      if (!s.active) s.connect();
    });
    return true;
  };

  /**
   * The app wants a connection, the socket is down and Socket.IO is waiting out its reconnect backoff: try now (the
   * network just came back, or the player is looking again). disconnect() on a socket that isn't connected fires no
   * 'disconnect' event; it only cancels the pending attempt, and connect() opens a fresh one. Queued messages stay.
   */
  const kick = () => {
    if (!real || !wantConnected || suspended || real.connected || !real.active) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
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
      // off() / off('connect') / off('idle-disconnect') also removed the helper's own listeners: put them back.
      if (fn === undefined && (ev === undefined || ev === 'connect' || ev === IDLE_DISCONNECT_EVENT)) addInternal(real);
      return api;
    },
    // Keyed like on(): an off(ev, fn) before the client loads drops a queued once too (a React cleanup).
    once(ev: string, fn: Listener) { run((s) => s.once(ev, fn), { kind: 'on', ev, fn }); return api; },
    emit(ev: string, ...args: unknown[]) { run((s) => s.emit(ev, ...args)); return api; },
    timeout(ms: number) { return { emit: (ev: string, ...args: unknown[]) => { run((s) => s.timeout(ms).emit(ev, ...args)); return api; } }; },
    connect() {
      wantConnected = true;
      suspended = false;
      // Only if still wanted when the client has loaded: a disconnect() in the meantime (canReachServer gave up after
      // 3 s on a slow network and the game went local) left a connected socket with no listeners until the idle sweep.
      ensure().then((s) => { if (wantConnected && !suspended && !s.active) s.connect(); }).catch((e) => console.error('socket.io-client failed to load', e));
      return api;
    },
    disconnect() {
      wantConnected = false;
      suspended = false;
      resuming = false;
      run((s) => s.disconnect());
      return api;
    },
  };
  return api as unknown as S;
}
