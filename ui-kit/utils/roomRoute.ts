/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Browser side of shared rooms (server-kit/cluster, docs/shared-rooms.md): the handshake names the room, so a
 * connection that lands on any Cloud Run instance reaches the instance that has the room. No imports.
 *
 *   const route = createRoomRoute();
 *   const socket = createLazySocket<Socket>(() => import('socket.io-client'), { transports: ['websocket'], auth: route.auth });
 *   // before connecting / emitting join-room or create-room for a code the player typed or a link carried:
 *   route.moveTo(socket, code);            // reconnects only if the socket is up with another room named
 *   // the server answered with the real code (room-created, joined, room-renamed): remember it for reconnects
 *   route.set(code);
 *   // left the room / back to the landing page:
 *   route.set('');
 *
 * socket.io-client calls `auth` at every (re)connect, so reconnects after a drop, a server restart or an idle
 * disconnect all name the room. Without a cluster on the server the extra auth field is ignored.
 */

export const ROUTE_AUTH_KEY = 'mgRoom';

/** "Comet 42" → "comet42" (ui-kit roomCodeKey). */
export function routeCode(v: unknown): string {
  return typeof v === 'string' ? v.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) : '';
}

interface RoutableSocket {
  readonly connected: boolean;
  connect(): unknown;
  disconnect(): unknown;
}

export interface RoomRoute {
  /** Pass as socket.io-client's `auth` option. */
  auth: (cb: (data: Record<string, unknown>) => void) => void;
  /** The room named in the next handshake ('' = none). */
  readonly code: string;
  /** Name `code` in later handshakes (no reconnect). */
  set(code: string): void;
  /**
   * Name `code` and make sure the live connection goes to it: if the socket is connected and its handshake named
   * another room (or none), it reconnects (emits made right after are sent once it is back). Returns true if it did.
   */
  moveTo(socket: RoutableSocket, code: string): boolean;
}

/** `base`: the app's own auth fields, if any (merged in at every handshake). */
export function createRoomRoute(base?: () => Record<string, unknown>): RoomRoute {
  let code = '';
  let sent: string | null = null; // the room the current connection's handshake named
  return {
    auth(cb) {
      sent = code;
      const extra = base ? base() : {};
      cb(code ? { ...extra, [ROUTE_AUTH_KEY]: code } : { ...extra });
    },
    get code() { return code; },
    set(c) { code = routeCode(c); },
    moveTo(socket, c) {
      code = routeCode(c);
      if (!socket.connected || sent === code) return false;
      socket.disconnect();
      socket.connect();
      return true;
    },
  };
}
