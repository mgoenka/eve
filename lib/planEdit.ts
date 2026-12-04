// Small edits to a finished plan that need no AI (free, and they work offline).
import { normalizeArrivals } from '../server/planTimes';

/** The fewest stops an evening keeps: removing goes no lower. */
export const MIN_STOPS = 2;

interface TimedStop {
  approxArrival: string;
  durationMinutes: number;
  walkMinutesFromPrev: number;
}

/**
 * The evening without stop `index`. The stops before it keep their times; the stop after it now comes straight
 * from the one before (its walk is the two walks added up: the way there can't be longer than that), and every
 * later stop moves up by the time the skipped one took. Removing the first stop keeps the next stop's own time.
 * Returns the same list when the stop can't be removed (out of range, or the evening would drop below MIN_STOPS).
 */
export function removeStop<T extends TimedStop>(stops: T[], index: number): T[] {
  if (!Number.isInteger(index) || index < 0 || index >= stops.length || stops.length <= MIN_STOPS) return stops;
  const gone = stops[index]!;
  const next = stops.slice();
  next.splice(index, 1);
  if (index > 0 && index < next.length) {
    const after = next[index]!;
    next[index] = { ...after, walkMinutesFromPrev: Math.max(0, gone.walkMinutesFromPrev || 0) + Math.max(0, after.walkMinutesFromPrev || 0) };
  }
  // Re-time from the (new) first stop's own arrival, so nothing before the skipped stop moves.
  return normalizeArrivals(next, next[0]!.approxArrival);
}
