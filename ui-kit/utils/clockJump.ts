/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Test helpers (not for app code): a room's rules run in process on the kit's LocalServer while the clock jumps,
 * the "host away for minutes" cases (a phone locked, a laptop asleep, a clock moved) that real timers never reach in
 * a test. Bingo's bingo/tests/sleepClaim.test.ts is the worked example; in an app's node --test file:
 *
 *   const clock = jumpClock();                       // Date.now() moves with clock.jump(ms); real timers unref'd
 *   const server = new LocalServer();
 *   attachMyRooms(server as never, { hostGraceMs: 60 * 60_000 });
 *   const host = await connectLocal(server);
 *   host.emit('create-room', { roomCode: 'sleepy42' });
 *   const { hostToken } = await nextEvent<{ hostToken: string }>(host, 'room-created');
 *   host.disconnect(); clock.jump(5 * 60_000);       // five minutes away
 *   const back = await connectLocal(server); …       // the same host back: its room, its phones, their actions
 *   clock.restore(); server.close();
 *
 * Only Date.now() jumps (what rooms compare for "how long away", stamps, expiry); setTimeout delays stay real, so
 * pass the room short graces or long ones as the case needs. LocalServer's own liveness check reads Date.now() too:
 * a socket left connected across a jump longer than its deadAfterMs is dropped, as after a real sleep.
 */
import { LocalClientSocket, loopbackPair, type LocalServer } from './localRoom';

export interface JumpClock {
  /** Moves Date.now() forward by `ms` (negative: back, a clock set back). */
  jump(ms: number): void;
  /** How far Date.now() is from the real clock now. */
  readonly skew: number;
  /** Puts Date.now and setTimeout back. */
  restore(): void;
}

export function jumpClock(): JumpClock {
  const realNow = Date.now;
  const realSetTimeout = globalThis.setTimeout;
  let skew = 0;
  Date.now = () => realNow() + skew;
  // Timers a room leaves running (graces, sweeps) must not keep the test process alive.
  globalThis.setTimeout = ((fn: (...a: unknown[]) => void, ms?: number, ...a: unknown[]) => {
    const t = realSetTimeout(fn, ms, ...a);
    (t as { unref?: () => void }).unref?.();
    return t;
  }) as typeof setTimeout;
  // …but the test itself awaits timers too (nextEvent, a short wait), and with every timer unref'd Node would end the
  // run mid-await. One ref'd interval keeps the process up until restore().
  const keepAlive = setInterval(() => {}, 60_000);
  return {
    jump(ms: number) { skew += ms; },
    get skew() { return skew; },
    restore() { Date.now = realNow; globalThis.setTimeout = realSetTimeout; clearInterval(keepAlive); },
  };
}

/** A client socket connected to `server` over a loopback (the host's own screen, or a phone in a test). */
export async function connectLocal(server: LocalServer): Promise<LocalClientSocket> {
  const s = new LocalClientSocket(() => { const [mine, theirs] = loopbackPair(); server.attach(theirs); return mine; });
  const up = new Promise<void>((r) => s.once('connect', () => r()));
  s.connect();
  await up;
  return s;
}

/** The next `ev` on `socket` (its first argument), or a rejection naming the event after `ms` real milliseconds. */
export function nextEvent<T = unknown>(socket: LocalClientSocket, ev: string, ms = 3000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${ev}`)), ms);
    socket.once(ev, (v: unknown) => { clearTimeout(t); resolve(v as T); });
  });
}
