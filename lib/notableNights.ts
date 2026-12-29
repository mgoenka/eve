// Nights that change how an evening goes (bookings, set menus, closures, a midnight countdown). Most go by calendar
// date alone so every year works; Diwali and Holi follow the Hindu lunar calendar, so they are listed per year (a
// year with no entry simply has no such night: never guess). The planner gets a line about it; the When field names
// the night.

export interface NotableNight {
  /** Shown under the date ("Tonight · New Year's Eve"). */
  name: string;
  /** For the planner prompt. */
  note: string;
}

const NIGHTS: Record<string, NotableNight> = {
  '01-01': {
    name: "New Year's Day",
    note: 'Many restaurants and bars close or keep short hours on New Year\u2019s Day: pick places that are plausibly open, and keep the pace relaxed.',
  },
  '02-14': {
    name: "Valentine's Day",
    note: 'Restaurants fill up early and many serve set menus at higher prices: say to book ahead in the dinner stop\u2019s whyThisFits. For a vibe that is not a date, steer clear of the most romantic hot spots.',
  },
  '10-31': {
    name: 'Halloween',
    note: 'Expect costume crowds and themed parties at bars; for a Family evening keep it early and kid-friendly.',
  },
  '12-24': {
    name: 'Christmas Eve',
    note: 'Many places close early or are fully booked on Christmas Eve: pick places plausibly open that night and say to book ahead in the dinner stop\u2019s whyThisFits; festive spots (lights, a market) fit well.',
  },
  '12-25': {
    name: 'Christmas Day',
    note: 'Many restaurants and bars are closed on Christmas Day: pick places plausibly open (hotel restaurants, cuisines that often stay open) and keep the evening simple.',
  },
  '12-31': {
    name: "New Year's Eve",
    note: 'Restaurants book out early, many serve set menus at higher prices and bars may charge a cover: say to book ahead in the dinner stop\u2019s whyThisFits and keep the budget in mind. If the evening runs to 11 PM or later, end at a place to see in the New Year at midnight (a countdown, a fireworks view or a toast).',
  },
};

const DIWALI: NotableNight = {
  name: 'Diwali',
  note: 'Where Diwali is widely celebrated, families gather at home and many restaurants close early or serve festive menus, while streets fill with lights and fireworks: pick places plausibly open that night, say to book ahead in the dinner stop\u2019s whyThisFits, and a spot to see the lights or fireworks fits well. Elsewhere it is an ordinary night, so plan as usual.',
};
const HOLI: NotableNight = {
  name: 'Holi',
  note: 'Where Holi is widely celebrated, the day is for playing with colours and many places open late or stay shut until the evening: keep the first stops relaxed, pick places plausibly open, and a festive meal or sweets fit well. Elsewhere it is an ordinary night, so plan as usual.',
};

// The main festival day (Diwali: Lakshmi Puja; Holi: the colours day, Dhulandi), as listed by Drik Panchang and
// AstroSage for New Delhi. 2025-2028 match Bingo's lib/holidays.ts; 2029-2030 checked against both on 2026-12-28.
const LUNAR_NIGHTS: Record<string, NotableNight> = {
  '2025-10-20': DIWALI,
  '2026-11-08': DIWALI,
  '2027-10-29': DIWALI,
  '2028-10-17': DIWALI,
  '2029-11-05': DIWALI,
  '2030-10-26': DIWALI,
  '2026-03-04': HOLI,
  '2027-03-22': HOLI,
  '2028-03-11': HOLI,
  '2029-03-01': HOLI,
  '2030-03-20': HOLI,
};

/** The notable night on `iso` (YYYY-MM-DD), or null. */
export function notableNight(iso: string): NotableNight | null {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  return NIGHTS[`${m[1]}-${m[2]}`] ?? LUNAR_NIGHTS[iso] ?? null;
}

/** The planner prompt's line for a notable night on `iso` ("\nIt is Diwali. …"), or '' on any other day. */
export function notableNightPromptLine(iso: string): string {
  const night = notableNight(iso);
  return night ? `\nIt is ${night.name}. ${night.note}` : '';
}
