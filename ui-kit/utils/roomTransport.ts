/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * One socket for a room game that can be online or on a device (docs/nearby-play.md), so players never pick a mode:
 *
 *   const socket = createRoomSocket<Socket>(() => import('socket.io-client'), { transports: ['websocket'] });
 *   socket.on('joined', …); socket.emit('join', …);          // the game's code, unchanged
 *   socket.useLocal(new LocalClientSocket(dial));            // the room is on a device now (host offline, or a
 *   socket.useOnline();                                      //   phone found it nearby); back to the server
 *
 * Listeners the game adds (on/once/io.on) are kept here and moved to whichever socket is current, so a switch
 * keeps every handler. The online socket is the kit's lazy socket (createLazySocket: loads socket.io-client on
 * first connect, lets go when hidden). `canReachServer()` tells a host or phone whether the online room is
 * reachable right now.
 *
 * "Not reachable" must mean no internet, not a busy server (round 11, the 100-phone Bingo game): during a deploy, a
 * Cloud Run cold start or a burst of "429 Rate exceeded" the socket can take longer than the 2.5 s the games wait, and
 * an Android host then moved its room onto the device for good, so every phone on the website lost the game. So
 * canReachServer also asks the server's address over plain HTTP (`serverProbeUrl`, default /api/pulse/status): any
 * HTTP answer (a 429 or 503 included) means the internet is there, so it says true and the socket keeps trying.
 * `serverAnswers()` is that HTTP check alone, for a mid-game "move the room to this device?" decision.
 * ?nearbyDev=1 test tabs skip the HTTP check (their page server is up while the game server is meant to be gone).
 */
import { createLazySocket, type LazySocketOptions } from './lazySocket';

export interface RoomSocketOptions extends LazySocketOptions {
  /** Same-origin URL asked over HTTP to tell "server busy" from "no internet" (default '/api/pulse/status'; null = off). */
  serverProbeUrl?: string | null;
  /** Tests. */
  fetch?: typeof fetch;
}

/** ?nearbyDev=1 tabs (kit nearby.ts keeps the flag in sessionStorage). */
function nearbyDevTab(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location?.search ?? '').get('nearbyDev') === '1' || window.sessionStorage?.getItem('mgNearbyDev') === '1';
  } catch {
    return false;
  }
}
import type { LocalClientSocket } from './localRoom';

type Listener = (...args: any[]) => void;

/** What both sockets offer (socket.io-client's Socket, as the games use it). */
export interface RoomSocketLike {
  readonly connected: boolean;
  readonly active: boolean;
  readonly id: string | undefined;
  io: { on(ev: string, fn: Listener): unknown; off(ev: string, fn?: Listener): unknown };
  on(ev: string, fn: Listener): unknown;
  off(ev?: string, fn?: Listener): unknown;
  once(ev: string, fn: Listener): unknown;
  emit(ev: string, ...args: unknown[]): unknown;
  timeout(ms: number): { emit(ev: string, ...args: unknown[]): unknown };
  connect(): unknown;
  disconnect(): unknown;
}

export type RoomSocketMode = 'online' | 'local';

export interface RoomSocket extends RoomSocketLike {
  readonly mode: RoomSocketMode;
  /** Switch to a device room (disconnects the online socket first). */
  useLocal(local: LocalClientSocket): void;
  /** Switch back to the online room (disconnects the local socket first). */
  useOnline(): void;
  /**
   * Connect the online socket and wait for it (up to `ms`): true when the server answered: the socket connected, or
   * the server's address answered over HTTP meanwhile (any status: a restart or a 429 is not "no internet"; the socket
   * stays on and keeps trying). False, and the socket is disconnected, only when nothing answered. Only in online mode.
   */
  canReachServer(ms?: number): Promise<boolean>;
  /** True when the server's address answers over HTTP within `ms` (any status): the internet is up. */
  serverAnswers(ms?: number): Promise<boolean>;
}

interface Reg { kind: 'on' | 'once' | 'io'; ev: string; fn: Listener; bound: Listener }

export function createRoomSocket<S = RoomSocketLike>(
  load: () => Promise<{ io: (opts?: any) => unknown }>,
  ioOptions: Record<string, unknown> = {},
  opts: RoomSocketOptions = {},
): RoomSocket & S {
  const probeUrl = opts.serverProbeUrl === undefined ? '/api/pulse/status' : opts.serverProbeUrl;
  const doFetch = opts.fetch ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  /** Any HTTP answer from the server's address within `ms`. Never throws. */
  const serverAnswers = async (ms = 2500): Promise<boolean> => {
    if (!probeUrl || !doFetch || nearbyDevTab()) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    let url: string;
    try {
      url = new URL(probeUrl, typeof location !== 'undefined' ? location.href : undefined).href;
    } catch {
      return false;
    }
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctl?.abort(), ms);
    try {
      const res = await doFetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'manual', ...(ctl ? { signal: ctl.signal } : {}) });
      return !!res && typeof res.status === 'number';
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
  const online = createLazySocket(load as () => Promise<{ io: (opts?: any) => RoomSocketLike }>, ioOptions, opts) as unknown as RoomSocketLike;
  let current: RoomSocketLike = online;
  let mode: RoomSocketMode = 'online';
  const regs: Reg[] = [];

  const attach = (s: RoomSocketLike, r: Reg) => {
    if (r.kind === 'io') s.io.on(r.ev, r.bound);
    else s.on(r.ev, r.bound);
  };
  const detach = (s: RoomSocketLike, r: Reg) => {
    if (r.kind === 'io') s.io.off(r.ev, r.bound);
    else s.off(r.ev, r.bound);
  };
  const add = (kind: Reg['kind'], ev: string, fn: Listener) => {
    const r: Reg = { kind, ev, fn, bound: fn };
    if (kind === 'once') r.bound = (...a) => { remove(r); fn(...a); };
    regs.push(r);
    attach(current, r);
  };
  const remove = (r: Reg) => {
    const i = regs.indexOf(r);
    if (i >= 0) regs.splice(i, 1);
    detach(current, r);
  };
  const swap = (next: RoomSocketLike, nextMode: RoomSocketMode) => {
    if (next === current) return;
    for (const r of regs) detach(current, r);
    if (current.active || current.connected) current.disconnect();
    current = next;
    mode = nextMode;
    for (const r of regs) attach(current, r);
  };

  const api: RoomSocket = {
    get connected() { return current.connected; },
    get active() { return current.active; },
    get id() { return current.id; },
    get mode() { return mode; },
    io: {
      on(ev: string, fn: Listener) { add('io', ev, fn); return api.io; },
      off(ev: string, fn?: Listener) {
        for (const r of [...regs]) if (r.kind === 'io' && r.ev === ev && (fn === undefined || r.fn === fn)) remove(r);
        return api.io;
      },
    },
    on(ev: string, fn: Listener) { add('on', ev, fn); return api; },
    once(ev: string, fn: Listener) { add('once', ev, fn); return api; },
    off(ev?: string, fn?: Listener) {
      for (const r of [...regs]) if (r.kind !== 'io' && (ev === undefined || r.ev === ev) && (fn === undefined || r.fn === fn)) remove(r);
      return api;
    },
    emit(ev: string, ...args: unknown[]) { current.emit(ev, ...args); return api; },
    timeout(ms: number) { return current.timeout(ms); },
    connect() { current.connect(); return api; },
    disconnect() { current.disconnect(); return api; },
    useLocal(local) { swap(local as unknown as RoomSocketLike, 'local'); },
    useOnline() { swap(online, 'online'); },
    canReachServer(ms = 3000) {
      if (mode !== 'online') return Promise.resolve(false);
      if (online.connected) return Promise.resolve(true);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(false);
      return new Promise<boolean>((resolve) => {
        let done = false;
        let answered = false;
        const finish = (ok: boolean) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          online.off('connect', onOk);
          if (!ok && mode === 'online' && !online.connected) online.disconnect();
          resolve(ok);
        };
        const onOk = () => finish(true);
        // At the deadline: connected, or the server's address answered HTTP (busy or restarting, not offline).
        const timer = setTimeout(() => finish(online.connected || answered), ms);
        online.on('connect', onOk);
        if (!online.active) online.connect();
        void serverAnswers(Math.max(300, ms - 150)).then((ok) => { answered = ok; });
      });
    },
    serverAnswers,
  };
  return api as RoomSocket & S;
}
