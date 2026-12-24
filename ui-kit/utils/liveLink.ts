/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * A Socket.IO link can die without either end noticing for about 20 s (pingInterval + pingTimeout): a phone or TV
 * switching from Wi-Fi to mobile data, a router or carrier dropping the connection, a device waking from sleep. The
 * old link still says "connected", every message on it is lost, and nothing reconnects until the ping times out
 * (round 11, Bingo: every phone stopped at call 22 while the host's link was half-open; Bingo lib/liveLink.ts c8701ed).
 *
 * createLinkCheck sends with an ack: a link that answered before and doesn't answer within `ackMs` is dead and is
 * replaced at once (`replace()`: disconnect + connect; the app's 'connect' handler takes the room or seat back by
 * token). It only acts after the server has answered once on this page (a server without the kit's ping answer never
 * triggers it), only online, and at most once per `minGapMs`, so a slow network isn't made worse.
 *  - probe(): a tiny round trip, LINK_PING_EVENT, answered by the server kit itself (server-kit/idle-sockets, and by
 *    the edge instance for a tunnelled phone, server-kit/cluster), before any game handler or event limiter.
 *  - emit(ev, args, onAck): an app's own event with an ack (Bingo's game-state), checked the same way.
 * createLazySocket runs one for every room game: a probe on connect, when the page is shown or the network is back,
 * and every `intervalMs` while connected and visible.
 */
type Listener = (...args: any[]) => void;

/** The kit's link probe. The server answers `true` to it (a function as the last argument). */
export const LINK_PING_EVENT = 'mg-ping';

export interface LinkSocket {
  readonly connected: boolean;
  readonly id?: string | undefined;
  /** Room transport mode ('online' | 'local'); a device room's link has its own keep-alive. */
  readonly mode?: string;
  emit(ev: string, ...args: unknown[]): unknown;
  timeout(ms: number): { emit(ev: string, ...args: unknown[]): unknown };
}

export interface LinkCheckOptions {
  /** No answer within this long: the link is dead (default 6 s; a 150-card host state is ~40 KB compressed). */
  ackMs?: number;
  /** At most one forced reconnect per this long (default 30 s). */
  minGapMs?: number;
  now?: () => number;
  /** Replaces the dead link (default: socket.disconnect() then socket.connect()). */
  replace?: () => void;
  /** Called when a dead link was replaced (tests, logging). */
  onReplace?: () => void;
}

export function createLinkCheck(socket: LinkSocket & { disconnect?(): unknown; connect?(): unknown }, opts: LinkCheckOptions = {}) {
  const ackMs = opts.ackMs ?? 6000;
  const minGapMs = opts.minGapMs ?? 30_000;
  const now = opts.now ?? Date.now;
  const replace = opts.replace ?? (() => { socket.disconnect?.(); socket.connect?.(); });
  let answered = false;
  let replacedAt = -Infinity;
  let inFlight = 0;
  const online = () => (socket.mode ?? 'online') === 'online';

  const noAnswer = (sentOn: string | undefined) => {
    // Reconnected meanwhile (a new id), went to a device room, or already down: nothing to replace.
    if (!answered || !online() || !socket.connected || socket.id !== sentOn) return;
    if (now() - replacedAt < minGapMs) return;
    replacedAt = now();
    replace();
    opts.onReplace?.();
  };

  /** emit(ev, ...args) that replaces a dead link. An `onAck` gets the server's answer. */
  const emit = (ev: string, args: unknown[], onAck?: Listener) => {
    if (!online() || !socket.connected) { socket.emit(ev, ...args); return; }
    const sentOn = socket.id;
    inFlight++;
    socket.timeout(ackMs).emit(ev, ...args, (err: unknown, ...reply: unknown[]) => {
      inFlight--;
      if (err) { noAnswer(sentOn); return; }
      answered = true;
      onAck?.(...reply);
    });
  };
  return {
    emit,
    /** The kit's ping (one at a time: a slow answer is not stacked up). */
    probe: () => { if (inFlight < 2) emit(LINK_PING_EVENT, []); },
    /** The server has answered on this page. */
    get answered() { return answered; },
  };
}
