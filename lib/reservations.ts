// Reservation deep-link builder. None of OpenTable / Resy / Tock have a
// public booking API for third-party clients, but every one of them
// supports a search URL with the restaurant name + city + party size +
// date + time pre-filled. We send the user there with one click, the
// page lands with the right inputs, the user confirms, the booking is
// theirs. This is the right move from a UX standpoint until we ink
// individual partnership APIs.

import { stopSpans } from './ics';

export type ReservationPlatform = 'opentable' | 'resy' | 'tock';

export interface ReservationLinkInput {
  restaurantName: string;
  city: string;            // e.g. "Mountain View, CA"
  party?: number;          // 2 default
  whenISO?: string;        // YYYY-MM-DD
  startTime?: string;      // 24-hour "HH:MM"
}

const pad2 = (n: number) => String(n).padStart(2, '0');
/** Today on the device's own calendar (toISOString is the UTC date: yesterday or tomorrow for part of the day). */
const localToday = (now = new Date()) => `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

function isoDate(d?: string): string {
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  return localToday();
}

/**
 * The date and time to book stop `index` for: its own arrival on the card (dessert at 9:10 PM, not the evening's
 * 7:30 PM start), on the next day when it is after midnight. Falls back to the evening's date and start time.
 */
export function bookingSlot(
  whenISO: string,
  startTime: string,
  stops: { approxArrival?: string; durationMinutes?: number }[],
  index: number,
): { whenISO: string; startTime: string } {
  const span = stopSpans(stops)[index];
  if (!span || !/^\d{4}-\d{2}-\d{2}$/.test(whenISO)) return { whenISO, startTime };
  const [y, m, d] = whenISO.split('-').map(Number) as [number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d + Math.floor(span.start / 1440)));
  const mins = ((span.start % 1440) + 1440) % 1440;
  return {
    whenISO: `${day.getUTCFullYear()}-${pad2(day.getUTCMonth() + 1)}-${pad2(day.getUTCDate())}`,
    startTime: `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`,
  };
}

function timeOrDefault(t?: string): string {
  if (t && /^\d{1,2}:\d{2}$/.test(t)) {
    const [hh, mm] = t.split(':');
    return `${hh.padStart(2, '0')}:${mm}`;
  }
  return '19:30';
}

export function openTableUrl(input: ReservationLinkInput): string {
  const date = isoDate(input.whenISO);
  const time = timeOrDefault(input.startTime);
  const dateTime = `${date}T${time}`;
  const term = encodeURIComponent(`${input.restaurantName} ${input.city}`.trim());
  const partySize = String(input.party || 2);
  return `https://www.opentable.com/s?term=${term}&dateTime=${encodeURIComponent(dateTime)}&covers=${partySize}`;
}

export function resyUrl(input: ReservationLinkInput): string {
  // Resy doesn't accept date / time in the URL but it accepts query + venue
  // search. Send them to the search page; the venue page itself shows the
  // date picker.
  const q = encodeURIComponent(`${input.restaurantName} ${input.city}`.trim());
  return `https://resy.com/cities/all/search?query=${q}`;
}

export function tockUrl(input: ReservationLinkInput): string {
  // Tock's search supports a query string; venue page handles the booking.
  const q = encodeURIComponent(`${input.restaurantName} ${input.city}`.trim());
  return `https://www.exploretock.com/search?query=${q}`;
}

export interface ReservationLink {
  platform: ReservationPlatform;
  label: string;
  url: string;
}

// Build all three platform links. Stop cards can render the user's
// preferred one (defaults to OpenTable since it has the most coverage and
// our deepest pre-fill).
export function buildReservationLinks(input: ReservationLinkInput): ReservationLink[] {
  return [
    { platform: 'opentable', label: 'OpenTable', url: openTableUrl(input) },
    { platform: 'resy', label: 'Resy', url: resyUrl(input) },
    { platform: 'tock', label: 'Tock', url: tockUrl(input) },
  ];
}
