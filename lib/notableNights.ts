// Nights that change how an evening goes (bookings, set menus, closures, a midnight countdown), by calendar date
// alone so every year works. The planner gets a line about it; the When field names the night.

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

/** The notable night on `iso` (YYYY-MM-DD), or null. */
export function notableNight(iso: string): NotableNight | null {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? NIGHTS[`${m[1]}-${m[2]}`] ?? null : null;
}
