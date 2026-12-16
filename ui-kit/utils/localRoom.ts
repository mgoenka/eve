/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Rooms with no server (docs/nearby-play.md): the host's own device runs a game's room code, and phones reach it
 * over a Link (Nearby Connections on Android, a BroadcastChannel between tabs in tests, or a loopback for the
 * host's own screen). Two halves, each a stand-in for the part of Socket.IO the games use:
 *
 *   LocalServer       ~ socket.io Server: on('connection'), to(room).emit, emit, sockets.sockets,
 *                       sockets.adapter.rooms. Its sockets have id, data, connected, join, leave, emit,
 *                       to(room).emit, on (acks as the last argument), use (middleware), disconnect.
 *   LocalClientSocket ~ socket.io-client Socket: on/off/once, emit (with an ack callback), timeout(ms).emit,
 *                       connect/disconnect, connected/active/id, io.on('reconnect'), reconnecting after a drop.
 *
 * So a game's room handlers (written against Socket.IO) run unchanged in the browser, and its screens keep their
 * socket calls. Every message is JSON text on the Link (frames below), the same shape whatever carries it.
 *
 * Frames (protocol 1): hello {v} → welcome {id} | refuse {why}; ev {ev, a, k?} (k = ack id); ack {k, a}; bye;
 * ping/pong every KEEPALIVE_MS (a peer silent for DEAD_AFTER_MS is gone: a closed tab, a phone out of range).
 * Each socket is in a room named by its own id, like Socket.IO, so io.to(socketId) reaches it.
 */

type Listener = (...args: any[]) => void;

/** A two-way text pipe to one peer. send() after close() is ignored; onClose fires once. */
export interface Link {
  send(data: string): void;
  onMessage(fn: (data: string) => void): void;
  onClose(fn: () => void): void;
  close(): void;
}

export const LOCAL_ROOM_PROTOCOL = 1;
/** How often a connected client pings the room (ms). */
export const KEEPALIVE_MS = 5000;
/** A peer that sent nothing for this long is treated as gone (ms). */
export const DEAD_AFTER_MS = 15000;
/** Socket.IO's own event names: a peer can't send these as game events. */
const RESERVED = new Set(['connect', 'connect_error', 'disconnect', 'disconnecting', 'newListener', 'removeListener']);

type Frame =
  | { t: 'hello'; v: number }
  | { t: 'welcome'; id: string }
  | { t: 'refuse'; why: string }
  | { t: 'ev'; ev: string; a: unknown[]; k?: number }
  | { t: 'ack'; k: number; a: unknown[] }
  | { t: 'ping' }
  | { t: 'pong' }
  | { t: 'bye' };

function parse(data: string): Frame | null {
  try {
    const f = JSON.parse(data) as Frame;
    return f && typeof f === 'object' && typeof (f as { t?: unknown }).t === 'string' ? f : null;
  } catch {
    return null;
  }
}

/** A minimal event emitter: once-wrappers remember their listener so off(ev, fn) removes them too. */
class Emitter {
  private map = new Map<string, Listener[]>();
  on(ev: string, fn: Listener): void {
    const l = this.map.get(ev);
    if (l) l.push(fn); else this.map.set(ev, [fn]);
  }
  once(ev: string, fn: Listener): void {
    const w: Listener & { orig?: Listener } = (...a) => { this.off(ev, w); fn(...a); };
    w.orig = fn;
    this.on(ev, w);
  }
  off(ev?: string, fn?: Listener): void {
    if (ev === undefined) { this.map.clear(); return; }
    if (fn === undefined) { this.map.delete(ev); return; }
    const l = this.map.get(ev);
    if (!l) return;
    const i = l.findIndex((x) => x === fn || (x as { orig?: Listener }).orig === fn);
    if (i >= 0) l.splice(i, 1);
    if (!l.length) this.map.delete(ev);
  }
  fire(ev: string, ...a: unknown[]): void {
    for (const fn of [...(this.map.get(ev) ?? [])]) {
      try { fn(...a); } catch (e) { console.error(e); }
    }
  }
  has(ev: string): boolean { return !!this.map.get(ev)?.length; }
}

let seq = 0;
const newId = (): string => `l${Date.now().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export interface LocalServerOptions {
  /** Largest frame accepted from a peer, in characters (Socket.IO's maxHttpBufferSize). Default 64 KB. */
  maxFrame?: number;
  /** A client silent this long is let go (ms). Default DEAD_AFTER_MS. */
  deadAfterMs?: number;
  /**
   * The host page going away (reload, close, app to the back with the page dropped): say goodbye to every phone and
   * close its link, so phones redial at once instead of waiting out the keep-alive (~15 s). Default true.
   */
  byeOnPageHide?: boolean;
}

/** One connected peer, as the room code sees it (a Socket.IO server-side socket). */
export class LocalServerSocket {
  readonly id: string;
  data: Record<string, any> = {};
  connected = true;
  /** Rooms this socket is in. */
  readonly rooms = new Set<string>();
  private server: LocalServer;
  private link: Link;
  private handlers = new Emitter();
  private middleware: Array<(packet: unknown[], next: (err?: Error) => void) => void> = [];
  private lastSeen = Date.now();
  private watchdog: ReturnType<typeof setInterval> | undefined;

  constructor(server: LocalServer, link: Link, id: string) {
    this.server = server;
    this.link = link;
    this.id = id;
    // A client that stops talking (tab closed, out of range, no disconnect from the transport) is let go.
    const dead = server._deadAfterMs;
    this.watchdog = setInterval(() => {
      if (Date.now() - this.lastSeen > dead) { this._closed('ping timeout'); this.link.close(); }
    }, Math.min(KEEPALIVE_MS, dead / 3));
    (this.watchdog as unknown as { unref?: () => void }).unref?.();
  }

  on(ev: string, fn: Listener): this { this.handlers.on(ev, fn); return this; }
  once(ev: string, fn: Listener): this { this.handlers.once(ev, fn); return this; }
  off(ev?: string, fn?: Listener): this { this.handlers.off(ev, fn); return this; }
  use(fn: (packet: unknown[], next: (err?: Error) => void) => void): this { this.middleware.push(fn); return this; }
  join(room: string): void { this.server._join(this, room); }
  leave(room: string): void { this.server._leave(this, room); }
  emit(ev: string, ...args: unknown[]): boolean {
    if (this.connected) this._send({ t: 'ev', ev, a: args });
    return true;
  }
  /** Everyone in `room` but this socket. */
  to(room: string): { emit(ev: string, ...args: unknown[]): boolean } {
    return { emit: (ev, ...args) => { this.server._emitTo(room, ev, args, this.id); return true; } };
  }
  disconnect(_close?: boolean): this {
    if (this.connected) {
      this._send({ t: 'bye' });
      this._closed('server namespace disconnect');
      this.link.close();
    }
    return this;
  }

  /** @internal */
  _send(f: Frame): void {
    try { this.link.send(JSON.stringify(f)); } catch (e) { console.error(e); }
  }

  /** @internal An already-encoded frame (a room emit encodes once for everyone). */
  _sendRaw(data: string): void {
    try { this.link.send(data); } catch (e) { console.error(e); }
  }

  /** @internal A frame from the peer. */
  _receive(f: Frame): void {
    this.lastSeen = Date.now();
    if (f.t === 'ping') { this._send({ t: 'pong' }); return; }
    if (f.t === 'bye') { this._closed('client namespace disconnect'); this.link.close(); return; }
    if (f.t !== 'ev' || typeof f.ev !== 'string' || RESERVED.has(f.ev) || !Array.isArray(f.a)) return;
    const args: unknown[] = [...f.a];
    if (typeof f.k === 'number') {
      const k = f.k;
      let used = false;
      args.push((...res: unknown[]) => { if (used || !this.connected) return; used = true; this._send({ t: 'ack', k, a: res }); });
    }
    const packet = [f.ev, ...args];
    let i = 0;
    const next = (err?: Error) => {
      if (err || !this.connected) return;
      const mw = this.middleware[i++];
      if (mw) { try { mw(packet, next); } catch (e) { console.error(e); } return; }
      this.handlers.fire(f.ev, ...args);
    };
    next();
  }

  /** @internal */
  _closed(reason: string): void {
    if (!this.connected) return;
    this.connected = false;
    clearInterval(this.watchdog);
    this.server._remove(this);
    this.handlers.fire('disconnect', reason);
  }
}

/** The room server, in the page (a Socket.IO Server with one namespace). */
export class LocalServer {
  readonly sockets = { sockets: new Map<string, LocalServerSocket>(), adapter: { rooms: new Map<string, Set<string>>() } };
  private events = new Emitter();
  private maxFrame: number;
  private closed = false;
  private offPageHide: (() => void) | null = null;
  /** @internal */
  readonly _deadAfterMs: number;

  constructor(opts: LocalServerOptions = {}) {
    this.maxFrame = opts.maxFrame ?? 64 * 1024;
    this._deadAfterMs = opts.deadAfterMs ?? DEAD_AFTER_MS;
    if (opts.byeOnPageHide !== false && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      // Not close(): a page kept in the back/forward cache comes back and takes phones again (they redial).
      const bye = () => { for (const s of [...this.sockets.sockets.values()]) s.disconnect(true); };
      window.addEventListener('pagehide', bye);
      this.offPageHide = () => window.removeEventListener('pagehide', bye);
    }
  }

  on(ev: 'connection', fn: (socket: LocalServerSocket) => void): this { this.events.on(ev, fn); return this; }
  to(room: string): { emit(ev: string, ...args: unknown[]): boolean } {
    return { emit: (ev, ...args) => { this._emitTo(room, ev, args); return true; } };
  }
  in(room: string): { emit(ev: string, ...args: unknown[]): boolean } { return this.to(room); }
  emit(ev: string, ...args: unknown[]): boolean {
    for (const s of this.sockets.sockets.values()) s.emit(ev, ...args);
    return true;
  }

  /** A new peer: it becomes a socket after its hello (protocol checked), then 'connection' fires. */
  attach(link: Link): void {
    if (this.closed) { link.close(); return; }
    let socket: LocalServerSocket | null = null;
    link.onMessage((data) => {
      if (typeof data !== 'string' || data.length > this.maxFrame) return;
      const f = parse(data);
      if (!f) return;
      if (!socket) {
        if (f.t !== 'hello') return;
        if (f.v !== LOCAL_ROOM_PROTOCOL) {
          try { link.send(JSON.stringify({ t: 'refuse', why: 'version' } satisfies Frame)); } catch { /* gone */ }
          link.close();
          return;
        }
        socket = new LocalServerSocket(this, link, newId());
        this.sockets.sockets.set(socket.id, socket);
        this._join(socket, socket.id); // its own room, as in Socket.IO: io.to(socket.id) reaches it
        socket._send({ t: 'welcome', id: socket.id });
        this.events.fire('connection', socket);
        return;
      }
      socket._receive(f);
    });
    link.onClose(() => socket?._closed('transport close'));
  }

  /** Disconnect everyone and stop accepting peers. */
  close(): void {
    this.closed = true;
    this.offPageHide?.();
    this.offPageHide = null;
    for (const s of [...this.sockets.sockets.values()]) s.disconnect(true);
  }

  /** @internal */
  _join(s: LocalServerSocket, room: string): void {
    s.rooms.add(room);
    let set = this.sockets.adapter.rooms.get(room);
    if (!set) { set = new Set(); this.sockets.adapter.rooms.set(room, set); }
    set.add(s.id);
  }
  /** @internal */
  _leave(s: LocalServerSocket, room: string): void {
    s.rooms.delete(room);
    const set = this.sockets.adapter.rooms.get(room);
    if (!set) return;
    set.delete(s.id);
    if (!set.size) this.sockets.adapter.rooms.delete(room);
  }
  /** @internal */
  _remove(s: LocalServerSocket): void {
    for (const r of [...s.rooms]) this._leave(s, r);
    this.sockets.sockets.delete(s.id);
  }
  /** @internal */
  _emitTo(room: string, ev: string, args: unknown[], except?: string): void {
    const set = this.sockets.adapter.rooms.get(room);
    if (!set) return;
    const data = JSON.stringify({ t: 'ev', ev, a: args } satisfies Frame);
    for (const id of [...set]) {
      if (id === except) continue;
      const s = this.sockets.sockets.get(id);
      if (s?.connected) s._sendRaw(data);
    }
  }
}

export interface LocalClientOptions {
  /** Waits before reconnect attempts after a drop (ms); the last one repeats. Default 1 s, 2 s, then 4 s. */
  reconnectDelays?: number[];
  /** Give up on one attempt (no welcome) after this long. Default 8 s. */
  connectTimeoutMs?: number;
  /** Ping the room this often (ms; default KEEPALIVE_MS); a room silent for 3 pings is dropped and redialed. */
  keepaliveMs?: number;
}

/**
 * The game's socket when the room is on a device: same API as socket.io-client's Socket for what the games use.
 * `dial` opens a fresh Link to the room each time (loopback for the host's own screen, Nearby for a phone); it may
 * reject or resolve null when the room can't be reached, and the socket keeps retrying while active.
 */
export class LocalClientSocket {
  connected = false;
  active = false;
  id: string | undefined = undefined;
  /** Frames queued while not connected (sent on connect, like Socket.IO's sendBuffer). */
  sendBuffer: string[] = [];
  readonly io: { on(ev: string, fn: Listener): unknown; off(ev: string, fn?: Listener): unknown };
  private dial: () => Promise<Link | null> | Link | null;
  private events = new Emitter();
  private manager = new Emitter();
  private link: Link | null = null;
  private acks = new Map<number, Listener>();
  /** Ack ids sent on the current link: a reply to them can only come on that link, so they go when it closes. */
  private sentAcks = new Set<number>();
  private nextAck = 1;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private everConnected = false;
  private delays: number[];
  private connectTimeoutMs: number;
  private keepaliveMs: number;

  constructor(dial: () => Promise<Link | null> | Link | null, opts: LocalClientOptions = {}) {
    this.dial = dial;
    this.delays = opts.reconnectDelays?.length ? opts.reconnectDelays : [1000, 2000, 4000];
    this.connectTimeoutMs = opts.connectTimeoutMs ?? 8000;
    this.keepaliveMs = opts.keepaliveMs ?? KEEPALIVE_MS;
    const m = this.manager;
    this.io = { on: (ev, fn) => { m.on(ev, fn); return this.io; }, off: (ev, fn) => { m.off(ev, fn); return this.io; } };
  }

  on(ev: string, fn: Listener): this { this.events.on(ev, fn); return this; }
  once(ev: string, fn: Listener): this { this.events.once(ev, fn); return this; }
  off(ev?: string, fn?: Listener): this { this.events.off(ev, fn); return this; }

  emit(ev: string, ...args: unknown[]): this {
    let k: number | undefined;
    if (typeof args[args.length - 1] === 'function') {
      k = this.nextAck++;
      this.acks.set(k, args.pop() as Listener);
    }
    const data = JSON.stringify({ t: 'ev', ev, a: args, ...(k ? { k } : {}) } satisfies Frame);
    if (this.connected && this.link) {
      this.link.send(data);
      if (k) this.sentAcks.add(k);
    } else this.sendBuffer.push(data);
    return this;
  }

  /** emit with an ack that gets (err, ...reply): err after `ms` with no reply (socket.io-client's timeout()). */
  timeout(ms: number): { emit(ev: string, ...args: unknown[]): unknown } {
    return {
      emit: (ev, ...args) => {
        const cb = typeof args[args.length - 1] === 'function' ? (args.pop() as Listener) : null;
        if (!cb) return this.emit(ev, ...args);
        let done = false;
        const k = this.nextAck; // the id the emit below takes: a reply after the timeout has nobody to call
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          this.acks.delete(k);
          this.sentAcks.delete(k);
          cb(new Error('operation has timed out'));
        }, ms);
        return this.emit(ev, ...args, (...res: unknown[]) => { if (done) return; done = true; clearTimeout(timer); cb(null, ...res); });
      },
    };
  }

  connect(): this {
    if (this.active) return this;
    this.active = true;
    this.attempt = 0;
    void this.open();
    return this;
  }

  disconnect(): this {
    this.active = false;
    clearTimeout(this.retryTimer);
    const link = this.link;
    this.link = null;
    if (link) {
      try { link.send(JSON.stringify({ t: 'bye' } satisfies Frame)); } catch { /* gone */ }
      link.close();
    }
    if (this.connected) {
      this.connected = false;
      this.events.fire('disconnect', 'io client disconnect');
    }
    return this;
  }

  private async open(): Promise<void> {
    if (!this.active || this.link) return;
    let link: Link | null = null;
    try { link = await this.dial(); } catch { link = null; }
    // disconnect() then connect() while a dial was out starts a second one: the one that lands second is closed (it
    // used to replace the first, which then stayed open with nobody listening until the room's watchdog let it go).
    if (!this.active || this.link) { link?.close(); return; }
    if (!link) { this.retry(); return; }
    this.link = link;
    let welcomed = false;
    let lastSeen = Date.now();
    let beat: ReturnType<typeof setInterval> | undefined;
    const timer = setTimeout(() => { if (!welcomed && this.link === link) link!.close(); }, this.connectTimeoutMs);
    link.onMessage((data) => {
      if (this.link !== link) return;
      const f = parse(data);
      if (!f) return;
      lastSeen = Date.now();
      if (f.t === 'pong') return;
      if (f.t === 'welcome') {
        welcomed = true;
        clearTimeout(timer);
        this.id = f.id;
        this.connected = true;
        const reconnect = this.everConnected;
        this.everConnected = true;
        this.attempt = 0;
        for (const d of this.sendBuffer.splice(0)) {
          link!.send(d);
          const k = (parse(d) as { k?: unknown } | null)?.k;
          if (typeof k === 'number') this.sentAcks.add(k);
        }
        // Keep-alive: ping the room; a room that stopped answering (host tab closed, out of range) is dropped and redialed.
        beat = setInterval(() => {
          if (this.link !== link) { clearInterval(beat); return; }
          if (Date.now() - lastSeen > this.keepaliveMs * 3) { link!.close(); return; }
          link!.send(JSON.stringify({ t: 'ping' } satisfies Frame));
        }, this.keepaliveMs);
        (beat as unknown as { unref?: () => void }).unref?.();
        this.events.fire('connect');
        if (reconnect) this.manager.fire('reconnect', 1);
      } else if (f.t === 'refuse') {
        this.events.fire('connect_error', new Error(f.why === 'version' ? 'Update the app to join this game' : 'Refused'));
      } else if (f.t === 'ev' && typeof f.ev === 'string' && Array.isArray(f.a)) {
        this.events.fire(f.ev, ...f.a);
      } else if (f.t === 'ack' && typeof f.k === 'number') {
        const cb = this.acks.get(f.k);
        this.acks.delete(f.k);
        this.sentAcks.delete(f.k);
        if (cb && Array.isArray(f.a)) { try { cb(...f.a); } catch (e) { console.error(e); } }
      } else if (f.t === 'bye') {
        link!.close();
      }
    });
    link.onClose(() => {
      clearTimeout(timer);
      clearInterval(beat);
      if (this.link !== link) return;
      this.link = null;
      // Replies that can't come any more (the room's side of this connection is gone): every emit with a lost ack
      // used to stay in the map for good (timeout() answers its caller, but left the entry behind).
      for (const k of this.sentAcks) this.acks.delete(k);
      this.sentAcks.clear();
      if (this.connected) {
        this.connected = false;
        this.events.fire('disconnect', 'transport close');
      } else if (!welcomed) {
        this.events.fire('connect_error', new Error('Could not reach the room'));
      }
      this.retry();
    });
    link.send(JSON.stringify({ t: 'hello', v: LOCAL_ROOM_PROTOCOL } satisfies Frame));
  }

  private retry(): void {
    if (!this.active) return;
    const wait = this.delays[Math.min(this.attempt, this.delays.length - 1)]!;
    this.attempt++;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => { void this.open(); }, wait);
  }
}

/**
 * Two Links joined back to back, delivering asynchronously and in order, like a network: frames sent before a
 * close() still arrive, then both ends close. For the host's own screen and for tests.
 */
export function loopbackPair(): [Link, Link] {
  const mk = () => ({ msg: [] as Array<(d: string) => void>, close: [] as Array<() => void>, sending: true, closed: false });
  const a = mk();
  const b = mk();
  const shut = (side: ReturnType<typeof mk>) => {
    if (side.closed) return;
    side.closed = true;
    side.sending = false;
    for (const fn of side.close) fn();
  };
  const end = (me: ReturnType<typeof mk>, peer: ReturnType<typeof mk>): Link => ({
    send(data) {
      if (!me.sending) return;
      queueMicrotask(() => { if (!peer.closed) for (const fn of peer.msg) fn(data); });
    },
    onMessage(fn) { me.msg.push(fn); },
    onClose(fn) { me.close.push(fn); },
    close() {
      if (!me.sending && !peer.sending) return;
      me.sending = false;
      peer.sending = false;
      // After the frames already on their way (microtasks run in order).
      queueMicrotask(() => { shut(me); shut(peer); });
    },
  });
  return [end(a, b), end(b, a)];
}
