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
 */
import { createLazySocket, type LazySocketOptions } from './lazySocket';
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
   * Connect the online socket and wait for it (up to `ms`): true when the server answered. The socket stays
   * connected on success and is disconnected on failure. Only in online mode.
   */
  canReachServer(ms?: number): Promise<boolean>;
}

interface Reg { kind: 'on' | 'once' | 'io'; ev: string; fn: Listener; bound: Listener }

export function createRoomSocket<S = RoomSocketLike>(
  load: () => Promise<{ io: (opts?: any) => unknown }>,
  ioOptions: Record<string, unknown> = {},
  opts: LazySocketOptions = {},
): RoomSocket & S {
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
        const finish = (ok: boolean) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          online.off('connect', onOk);
          if (!ok && mode === 'online' && !online.connected) online.disconnect();
          resolve(ok);
        };
        const onOk = () => finish(true);
        const timer = setTimeout(() => finish(online.connected), ms);
        online.on('connect', onOk);
        if (!online.active) online.connect();
      });
    },
  };
  return api as RoomSocket & S;
}
