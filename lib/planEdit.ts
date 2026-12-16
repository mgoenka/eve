// Small edits to a finished plan that need no AI (free, and they work offline).
import { normalizeArrivals, parseClock } from '../server/planTimes';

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

/**
 * The evening with stop `index` and the one after it trading places (free, offline). The evening still starts when
 * it did; each place keeps its walk (the legs are between the same streets, give or take), each stop keeps its own
 * length, and every arrival is worked out again. Returns the same list for an index with no next stop.
 */
export function swapStops<T extends TimedStop>(stops: T[], index: number): T[] {
  if (!Number.isInteger(index) || index < 0 || index + 1 >= stops.length) return stops;
  const next = stops.slice();
  const a = stops[index]!;
  const b = stops[index + 1]!;
  next[index] = { ...b, walkMinutesFromPrev: a.walkMinutesFromPrev };
  next[index + 1] = { ...a, walkMinutesFromPrev: b.walkMinutesFromPrev };
  return normalizeArrivals(next, stops[0]!.approxArrival);
}

/** Earliest start the Earlier chip moves an evening to (3 PM). */
export const EARLIEST_START = 15 * 60;

/** "19:30" (the form's start time) or "7:30 PM" (a card's arrival) -> minutes after midnight, or null. */
export function startMinutes(text: string): number | null {
  return parseClock(text);
}

/** Minutes after midnight -> "19:30" (the form's start time). */
export function hhmm(minutes: number): string {
  const t = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/**
 * The same evening starting at `start` ("19:30"): every stop keeps its place, length and walk, and moves by the
 * same amount. Returns the same list when `start` can't be read or nothing moves.
 */
export function retimeEvening<T extends TimedStop>(stops: T[], start: string): T[] {
  if (!stops.length || parseClock(start) === null) return stops;
  const next = normalizeArrivals(stops, start);
  return next.every((s, i) => s.approxArrival === stops[i]!.approxArrival) ? stops : next;
}

/**
 * Where the Earlier chip moves the evening: an hour before its first stop, never before EARLIEST_START, and never
 * later than it starts now. Null when it already starts at or before EARLIEST_START (or the time can't be read).
 */
export function earlierStart(firstArrival: string): string | null {
  const now = parseClock(firstArrival);
  if (now === null || now <= EARLIEST_START) return null;
  return hhmm(Math.max(EARLIEST_START, now - 60));
}

/** How much later "Running late" moves the rest of the evening each tap. */
export const LATE_MINUTES = 15;

/**
 * "Running late" on the night itself (free, offline): what's still ahead moves `minutes` later and what's done stays.
 * Before the first stop the whole evening starts later; at a stop you stay that much longer; on the way to the next
 * stop the walk takes that much longer. Each stop keeps its own length otherwise, so the cards, the calendar file and
 * the booking links all follow. Returns the same list when nothing can move.
 */
export function runLate<T extends TimedStop>(
  stops: T[],
  where: { state: 'soon'; stop: number } | { state: 'at'; stop: number } | { state: 'between'; next: number },
  minutes = LATE_MINUTES,
): T[] {
  if (!stops.length || !(minutes > 0)) return stops;
  const first = parseClock(stops[0]!.approxArrival);
  if (first === null) return stops;
  if (where.state === 'soon') return normalizeArrivals(stops, hhmm(first + minutes));
  const i = where.state === 'at' ? where.stop : where.next;
  const s = stops[i];
  if (!s) return stops;
  const next = stops.slice();
  next[i] =
    where.state === 'at'
      ? { ...s, durationMinutes: Math.min(480, Math.round(s.durationMinutes || 60) + minutes) }
      : { ...s, walkMinutesFromPrev: Math.min(240, Math.max(0, s.walkMinutesFromPrev || 0) + minutes) };
  return normalizeArrivals(next, stops[0]!.approxArrival);
}

/** The form's start time for a new plan: what is typed when it reads as a time, else 7:30 PM (a cleared time field). */
export const DEFAULT_START = '19:30';
export function formStart(startTime: string): string {
  return parseClock(startTime) !== null ? startTime : DEFAULT_START;
}

/**
 * The day a new plan is for: the form's date when it is a whole date from `today` on (a cleared date field, a date
 * still being typed or a past date typed past the picker's minimum all mean today).
 */
export function formDay(whenISO: string, today: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(whenISO) && whenISO >= today ? whenISO : today;
}

const KIND_WORDS: Record<string, string> = {
  dinner: 'dinner place',
  dessert: 'dessert place',
  drink: 'bar',
  walk: 'walk',
  live_music: 'live music venue',
  view: 'view',
  activity: 'activity',
};

/** What "Another place" asks Eve: a different real venue of the same kind for one stop, nothing else changed. */
export function replaceStopMessage(stops: { name: string; kind: string }[], index: number): string {
  const s = stops[index];
  if (!s) return '';
  const what = KIND_WORDS[s.kind] || 'place';
  return `Swap only Stop ${index + 1} (${s.name}) for a different real ${what} nearby that fits this evening just as well. Keep every other stop exactly as it is, with the same names.`;
}

/**
 * The evening with only stop `index` taken from Eve's answer (`pick`), whatever else her answer changed: every other
 * stop stays as it was (pictures and all), and the times are worked out again from the evening's own start.
 * Returns the same list when there is no pick or she named the same place.
 */
export function replaceOne<T extends TimedStop & { name: string }>(stops: T[], index: number, pick: T | undefined): T[] {
  const old = stops[index];
  if (!old || !pick || !pick.name.trim() || pick.name.trim().toLowerCase() === old.name.trim().toLowerCase()) return stops;
  const next = stops.slice();
  next[index] = { ...pick, walkMinutesFromPrev: index === 0 ? 0 : pick.walkMinutesFromPrev };
  return normalizeArrivals(next, stops[0]!.approxArrival);
}
