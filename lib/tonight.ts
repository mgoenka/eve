// "Now" on the evening itself: which stop you should be at, or how long until the first one, from the stop times on
// the cards and the device's own clock. Nothing is sent anywhere.
import { stopSpans } from './ics';

export interface NowStop {
  approxArrival?: string;
  durationMinutes?: number;
  name: string;
}

export type EveningNow =
  | { state: 'soon'; minutes: number; stop: number }
  | { state: 'at'; stop: number; next: number | null }
  | { state: 'between'; next: number; minutes: number };

/** Up to this long before the first stop, the plan says "Starts in …". */
export const SOON_MINUTES = 180;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Where the evening on `dateISO` stands at `now` (device time). Null when it isn't that evening: more than
 * SOON_MINUTES before the first stop, after the last one, another day, or no stops. Stops after midnight count
 * on the next calendar day.
 */
export function eveningNow(dateISO: string, stops: NowStop[], now: Date = new Date()): EveningNow | null {
  if (!DAY_RE.test(dateISO) || stops.length === 0) return null;
  const [y, m, d] = dateISO.split('-').map(Number) as [number, number, number];
  const midnight = new Date(y, m - 1, d, 0, 0, 0, 0);
  // Minutes since the evening's midnight, by calendar day and wall clock (a DST night keeps the card times).
  const dayDiff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - midnight.getTime()) / 86_400_000);
  const t = dayDiff * 1440 + now.getHours() * 60 + now.getMinutes();
  const spans = stopSpans(stops);
  const first = spans[0]!;
  if (t < first.start) {
    const minutes = first.start - t;
    return minutes <= SOON_MINUTES ? { state: 'soon', minutes, stop: 0 } : null;
  }
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i]!;
    if (t >= s.start && t < s.end) return { state: 'at', stop: i, next: i + 1 < spans.length ? i + 1 : null };
    const n = spans[i + 1];
    if (n && t >= s.end && t < n.start) return { state: 'between', next: i + 1, minutes: n.start - t };
  }
  return null;
}

/** "45 min", "1 h 5 min". */
export function minutesText(min: number): string {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** Minutes from the evening's midnight to `now` (negative before that day). */
function minutesIntoEvening(dateISO: string, now: Date): number {
  const [y, m, d] = dateISO.split('-').map(Number) as [number, number, number];
  const midnight = new Date(y, m - 1, d, 0, 0, 0, 0);
  const dayDiff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - midnight.getTime()) / 86_400_000);
  return dayDiff * 1440 + now.getHours() * 60 + now.getMinutes();
}

/** The evening on `dateISO` hasn't ended yet at `now`: a later day, or today before its last stop ends. */
export function eveningAhead(dateISO: string, stops: NowStop[], now: Date = new Date()): boolean {
  if (!DAY_RE.test(dateISO) || stops.length === 0) return false;
  const spans = stopSpans(stops);
  return minutesIntoEvening(dateISO, now) < spans[spans.length - 1]!.end;
}

/**
 * "Your recent evenings" with the evenings still to come first, soonest first (by date, then first stop), and the
 * rest after them in the order they were saved. Stable: nothing else moves.
 */
export function upcomingFirst<T extends { whenISO: string; stops: NowStop[] }>(list: T[], now: Date = new Date()): T[] {
  const ahead: { e: T; start: number }[] = [];
  const rest: T[] = [];
  for (const e of list) {
    if (eveningAhead(e.whenISO, e.stops, now)) ahead.push({ e, start: stopSpans(e.stops)[0]!.start });
    else rest.push(e);
  }
  ahead.sort((a, b) => (a.e.whenISO < b.e.whenISO ? -1 : a.e.whenISO > b.e.whenISO ? 1 : a.start - b.start));
  return [...ahead.map((x) => x.e), ...rest];
}
