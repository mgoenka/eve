// The evening as a few lines of text, for the share sheet: a group chat sees the plan without opening the link.
import { stopSpans } from './ics';
import { clockLabel, parseClock } from '../server/planTimes';

export interface ItineraryStop {
  name: string;
  kind?: string;
  approxArrival?: string;
}

const KIND_LABEL: Record<string, string> = {
  dinner: 'dinner',
  dessert: 'dessert',
  drink: 'drinks',
  walk: 'walk',
  live_music: 'live music',
  view: 'a view',
  activity: 'activity',
};

const oneLine = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * The evening's date for a shared message: "Tonight, Tue, Dec 1". A friend may read the message a day later, so the
 * calendar date always comes along; `relative` is the app's own "Tonight" / "Tomorrow" (or the date itself).
 */
export function shareWhen(iso: string, relative: string, locale?: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return relative;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!, 18).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' });
  return !relative || relative === date ? date : `${relative}, ${date}`;
}

/**
 * "Title\nCity · Tonight\n7:30 PM  Venue (dinner)\n…\nPlanned by Eve". Six stops at most, each line capped, so the
 * message stays short enough for any chat app.
 */
export function itineraryText(i: { title?: string; city?: string; when?: string; endsAt?: string; stops: ItineraryStop[] }): string {
  const head = oneLine(i.title, 80) || 'My evening';
  const ends = oneLine(i.endsAt, 12);
  const where = [oneLine(i.city, 60), oneLine(i.when, 30), ends ? `until ${ends}` : ''].filter(Boolean).join(' · ');
  const rows = i.stops.slice(0, 6).flatMap((s) => {
    const name = oneLine(s.name, 60);
    if (!name) return [];
    const at = oneLine(s.approxArrival, 12);
    const kind = KIND_LABEL[s.kind || ''];
    return [`${at ? `${at}  ` : ''}${name}${kind ? ` (${kind})` : ''}`];
  });
  return [head, where, ...rows, 'Planned by Eve'].filter(Boolean).join('\n');
}

/**
 * When the evening wraps up: the last stop's arrival plus its length ("11:10 PM"), so the sitter or the last train
 * can be planned. Empty when no stop has a time Eve can read.
 */
export function eveningEnds(stops: { approxArrival?: string; durationMinutes?: number }[]): string {
  if (!stops.some((s) => parseClock(s.approxArrival ?? '') !== null)) return '';
  const spans = stopSpans(stops);
  const last = spans[spans.length - 1];
  return last ? clockLabel(last.end) : '';
}

/** Walking directions in Google Maps to a stop, from the stop before it when there is one (else from where you are). */
export function walkingDirectionsUrl(to: string, city?: string, from?: string): string {
  const place = (name: string) => `${oneLine(name, 120)} ${oneLine(city, 120)}`.trim();
  const params = new URLSearchParams({ api: '1', destination: place(to), travelmode: 'walking' });
  if (from && oneLine(from, 120)) params.set('origin', place(from));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
