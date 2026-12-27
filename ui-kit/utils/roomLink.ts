// This device's link to its room (the game server, or a room on a device nearby), for a short notice on screen when
// it is down (round 11, 2026-12-24: players in India saw a frozen game with no word when their network or the server
// dropped). The socket keeps retrying on its own; the notice goes as soon as it is back.
// One kit copy (round 12) of the six games' lib/roomLink.ts (Derby, Trivio, Ascend, Showcase, Spello, Ballpark).
// React: hooks/useRoomLink.ts. Plain TypeScript here (tests: server-kit/test/ui-r12-kit-helpers.test.ts).

type Listener = (...args: any[]) => void;
export interface RoomLinkSocket {
  readonly connected: boolean;
  /** The app wants a connection (it hasn't disconnected on purpose). */
  readonly active: boolean;
  connect(): unknown;
  on(ev: string, fn: Listener): unknown;
  off(ev: string, fn?: Listener): unknown;
}

export interface RoomLink {
  /** Down for longer than a blip (graceMs). */
  down: boolean;
  /** The last try to reach the server failed (no network, DNS, the server refused or is restarting). */
  unreachable: boolean;
}

export const ROOM_LINK_UP: RoomLink = Object.freeze({ down: false, unreachable: false });

export interface RoomLinkOptions {
  /** A drop shorter than this shows nothing (default 2000 ms). */
  graceMs?: number | undefined;
  /** While not connected, ask the socket to connect again this often (default 5000 ms). */
  retryMs?: number | undefined;
}

/**
 * Watches `socket` and calls `onChange` with each new state (only when it changes). A drop shorter than `graceMs`
 * shows nothing. Still not connected after a few seconds counts as unreachable too: a phone that opened the page and
 * then lost the network may not even have the socket code yet, so this asks again every `retryMs` while the app
 * still wants the connection; a socket already trying does nothing new on connect(). Returns the stop function.
 */
export function watchRoomLink(socket: RoomLinkSocket, onChange: (link: RoomLink) => void, opts: RoomLinkOptions = {}): () => void {
  const graceMs = opts.graceMs ?? 2000;
  let cur = ROOM_LINK_UP;
  const set = (next: Partial<RoomLink>) => {
    const v = { ...cur, ...next };
    if (v.down === cur.down && v.unreachable === cur.unreachable) return;
    cur = v;
    onChange(v);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (!socket.connected) set({ down: true });
    }, graceMs);
  };
  const up = () => {
    clearTimeout(timer);
    timer = undefined;
    set(ROOM_LINK_UP);
  };
  const failed = () => {
    set({ unreachable: true });
    arm();
  };
  socket.on('connect', up);
  socket.on('disconnect', arm);
  socket.on('connect_error', failed);
  if (!socket.connected) arm();
  const poke = setInterval(() => {
    if (socket.connected || !socket.active) return;
    set({ unreachable: true });
    arm();
    socket.connect();
  }, opts.retryMs ?? 5000);
  return () => {
    clearTimeout(timer);
    clearInterval(poke);
    socket.off('connect', up);
    socket.off('disconnect', arm);
    socket.off('connect_error', failed);
  };
}

/**
 * The phone's notice: its own link first (down, and whether it is still trying), then the host's screen being away.
 * `retrying` is false once the socket stopped trying (idle room, or a long-gone host): the next tap reconnects.
 */
export function phoneLinkNotice(o: { down: boolean; unreachable: boolean; retrying: boolean; hostAway: boolean }): string | null {
  if (o.down) {
    if (!o.retrying) return 'Not connected. Tap anywhere to reconnect.';
    return o.unreachable
      ? "Can't reach the game server. Retrying… your seat is kept."
      : 'No connection. Reconnecting… your seat is kept.';
  }
  return o.hostAway ? 'The host’s screen is reconnecting… your seat is kept.' : null;
}
