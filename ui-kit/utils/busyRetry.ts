// "The AI is busy, come back in N s" (HTTP 503 ai_busy + Retry-After) costs nothing and usually clears within
// seconds, so an action the user asked for tries once more by itself after that wait instead of ending in an error.
// A second busy answer, a long wait or a cancelled action ends with the error as before (the app's Try again).
// One kit copy (round 12) of Recipe's and Travel's utils/busyRetry.ts (Travel's added `signal`). aiFetchJson's
// `busyRetry` option uses it for a single AI call; wrap a whole action (Recipe: on-device AI first, then the server)
// with retryOnceWhenBusy directly. Plain TypeScript, no React (tests: server-kit/test/ui-r12-kit-helpers.test.ts).

/** Seconds the server asked to wait, when `err` is a busy answer (kit AiBusyError or a raw 503 ai_busy); else null. */
export function busyRetryAfter(err: unknown): number | null {
  const e = err as { name?: unknown; status?: unknown; retryAfter?: unknown; body?: { error?: unknown; retryAfter?: unknown } | null } | null;
  if (!e || typeof e !== 'object') return null;
  const isBusy = e.name === 'AiBusyError' || (e.status === 503 && e.body?.error === 'ai_busy');
  if (!isBusy) return null;
  const s = Number(e.retryAfter ?? e.body?.retryAfter);
  return Number.isFinite(s) && s > 0 ? Math.round(s) : 5;
}

export interface BusyRetryOptions {
  /** False once the user cancelled or started something else: no second try. Default: always wanted. */
  stillWanted?: (() => boolean) | undefined;
  /** Told once before the wait (e.g. a toast "Trying again in 5 seconds…"). */
  onWait?: ((seconds: number) => void) | undefined;
  /** Longest wait worth doing by itself (default 20 s); a longer one ends in the error. */
  maxWaitS?: number | undefined;
  sleep?: ((ms: number) => Promise<void>) | undefined;
  /** Ends the wait early (the action was cancelled); no second try then. */
  signal?: AbortSignal | null | undefined;
}

const wait = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });

/**
 * Runs `run`; on a busy answer waits what the server asked (at least 2 s, at most `maxWaitS`) and runs it once more.
 * `run` gets the try number (0, then 1), e.g. to stay quiet on the first busy answer and speak on the last one.
 */
export async function retryOnceWhenBusy<T>(run: (attempt: number) => Promise<T>, opts: BusyRetryOptions = {}): Promise<T> {
  try {
    return await run(0);
  } catch (err) {
    const after = busyRetryAfter(err);
    const wanted = () => (opts.stillWanted?.() ?? true) && !opts.signal?.aborted;
    if (after === null || after > (opts.maxWaitS ?? 20) || !wanted()) throw err;
    const seconds = Math.max(2, after);
    opts.onWait?.(seconds);
    await (opts.sleep ?? ((ms) => wait(ms, opts.signal)))(seconds * 1000);
    if (!wanted()) throw err;
    return run(1);
  }
}
