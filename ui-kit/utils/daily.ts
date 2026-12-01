/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Daily challenges (Ascend Daily, Spello Daily, Price of the Day, Ballpark Daily, …): the day key, the time until the
 * next one, and a play streak, the same way in every app. Pure functions; the app stores the streak where it keeps
 * its daily results (so the kit backup syncs it).
 *
 *   const today = localDayKey();                       // '2026-12-01' in the player's own time zone
 *   streak = recordDailyPlay(streak, today);           // on the first real move or finish of the day
 *   currentStreak(streak, today)                       // 0 once a day was missed
 *   <NextDailyCountdown />                             // "Next daily in 5h 12m"
 */

export interface DailyStreak {
  /** Last day played ('YYYY-MM-DD'), '' if never. */
  last: string;
  /** Days in a row up to and including `last`. */
  count: number;
  /** Longest run so far. */
  best?: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 'YYYY-MM-DD' for `now` in the device's own time zone (a daily turns over at the player's midnight). */
export function localDayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The day before / after a 'YYYY-MM-DD' key (calendar days, no time zone involved). */
export function shiftDayKey(day: string, by: number): string {
  if (!DAY_RE.test(day)) return day;
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10);
}

/** Milliseconds until the player's next local midnight (at least 1). */
export function msUntilNextDay(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1, next.getTime() - now.getTime());
}

/** "5h 12m", "12m", "under a minute". */
export function formatUntil(ms: number): string {
  const mins = Math.floor(Math.max(0, ms) / 60_000);
  if (mins < 1) return 'under a minute';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

const clean = (s: DailyStreak | null | undefined): DailyStreak => {
  const last = s && typeof s.last === 'string' && DAY_RE.test(s.last) ? s.last : '';
  const count = last && s && Number.isFinite(s.count) && s.count > 0 ? Math.floor(s.count) : 0;
  const best = Math.max(count, s && Number.isFinite(s.best) && (s.best as number) > 0 ? Math.floor(s.best as number) : 0);
  return { last, count, best };
};

/**
 * The streak after playing on `day`: +1 when the last play was the day before, unchanged for a second play the same
 * day (or an older day: a tab left open since yesterday never resets it), else a new run of 1.
 */
export function recordDailyPlay(streak: DailyStreak | null | undefined, day: string): DailyStreak {
  const s = clean(streak);
  if (!DAY_RE.test(day)) return s;
  if (s.last && day <= s.last) return s;
  const count = s.last === shiftDayKey(day, -1) ? s.count + 1 : 1;
  return { last: day, count, best: Math.max(s.best ?? 0, count) };
}

/** Days in a row as of `today`: still counting if they played today or yesterday, else 0. */
export function currentStreak(streak: DailyStreak | null | undefined, today: string = localDayKey()): number {
  const s = clean(streak);
  return s.last === today || s.last === shiftDayKey(today, -1) ? s.count : 0;
}

/** Two devices' streaks (backup merge): the later last day wins; the same day keeps the longer run. */
export function mergeStreaks(a: DailyStreak | null | undefined, b: DailyStreak | null | undefined): DailyStreak {
  const x = clean(a);
  const y = clean(b);
  const win = x.last > y.last ? x : y.last > x.last ? y : x.count >= y.count ? x : y;
  return { ...win, best: Math.max(x.best ?? 0, y.best ?? 0, win.count) };
}

/** A streak worth celebrating (3, 7, 14, 30, 50, 100, then every 100), else null. */
export function streakMilestone(count: number): number | null {
  if ([3, 7, 14, 30, 50].includes(count)) return count;
  return count >= 100 && count % 100 === 0 ? count : null;
}
