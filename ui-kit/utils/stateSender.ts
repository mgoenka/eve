/**
 * The host screen's game-state sender (round 11, 2026-12-24, big rooms). The first change goes out at once; changes
 * that follow within `gapMs` go out as one, the latest, when the gap is over. Every phone that joins (or comes back
 * after a server restart) asks the host for the board and the host re-renders per phone, so a room of 150 phones
 * made hundreds of full broadcasts in a second (150 × 150 frames); now it makes a handful, and the last state always
 * goes out. Plain TypeScript, no React. One kit copy (round 12) of Derby's, Showcase's and Ballpark's
 * utils/stateSender.ts (tests: server-kit/test/ui-r12-kit-helpers.test.ts).
 */
export interface StateSender<T> {
  /** Send this state now, or as the latest of a burst once the gap is over. */
  send(state: T): void;
  /** Drop a state still waiting (the screen stops hosting). */
  cancel(): void;
}

export function createStateSender<T>(emit: (state: T) => void, gapMs = 120, now: () => number = Date.now): StateSender<T> {
  let lastAt = -Infinity;
  let pending: { state: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    if (!pending) return;
    const { state } = pending;
    pending = null;
    lastAt = now();
    emit(state);
  };
  return {
    send(state) {
      const wait = lastAt + gapMs - now();
      if (wait <= 0 && !timer) {
        lastAt = now();
        emit(state);
        return;
      }
      pending = { state };
      if (!timer) timer = setTimeout(flush, Math.max(0, wait));
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}
