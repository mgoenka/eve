// The link preview of a shared evening (?e=, base64url JSON with a city and stops): what a group chat shows
// before anyone opens it. The day and first stop time come from the plan itself (a calendar date, no time zone).
import { parseClock, clockLabel } from './planTimes.ts';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-12" -> "Sat, Dec 12", or '' when it isn't a date. */
export function previewDay(iso: unknown): string {
  if (typeof iso !== 'string' || !DAY_RE.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return '';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** Cut to whole characters so an emoji is never split into a broken "\uFFFD" in a link preview. */
const clip = (s: string, n: number) => Array.from(s).slice(0, n).join('');

export function sharedEveningPreview(raw: string): { title: string; description: string } | null {
  if (!raw || raw.length > 12_000) return null;
  try {
    const e = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    const cityName = typeof e?.city === 'string' ? clip(e.city.split(',')[0].trim(), 80) : '';
    const list: any[] = Array.isArray(e?.stops) ? e.stops : [];
    const stops: string[] = list
      .map((s: any) => (typeof s?.name === 'string' ? clip(s.name.trim(), 120) : ''))
      .filter(Boolean)
      .slice(0, 6);
    if (!cityName || !stops.length) return null;
    const first = parseClock(typeof list[0]?.approxArrival === 'string' ? list[0].approxArrival : '');
    const when = [previewDay(e?.whenISO), first !== null ? `from ${clockLabel(first)}` : ''].filter(Boolean).join(' ');
    return { title: `An evening in ${cityName}`, description: `${when ? `${when}: ` : ''}${stops.join(' · ')}. Planned by Eve.` };
  } catch {
    return null;
  }
}
