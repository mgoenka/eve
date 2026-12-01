// The evening as a few lines of text, for the share sheet: a group chat sees the plan without opening the link.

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
export function itineraryText(i: { title?: string; city?: string; when?: string; stops: ItineraryStop[] }): string {
  const head = oneLine(i.title, 80) || 'My evening';
  const where = [oneLine(i.city, 60), oneLine(i.when, 30)].filter(Boolean).join(' · ');
  const rows = i.stops.slice(0, 6).flatMap((s) => {
    const name = oneLine(s.name, 60);
    if (!name) return [];
    const at = oneLine(s.approxArrival, 12);
    const kind = KIND_LABEL[s.kind || ''];
    return [`${at ? `${at}  ` : ''}${name}${kind ? ` (${kind})` : ''}`];
  });
  return [head, where, ...rows, 'Planned by Eve'].filter(Boolean).join('\n');
}
