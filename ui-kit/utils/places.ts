/**
 * Places the way every app shows them (the Buzzer style): 🥇 1st, 🥈 2nd, 🥉 3rd, then #4 and on.
 * Pills on player cards use the RankBadge component; lists and text use these.
 */
export const MEDALS = ['🥇', '🥈', '🥉'] as const;
const NAMES = ['1st', '2nd', '3rd'];

/** "🥇 1st", "🥈 2nd", "🥉 3rd", then "#4"… */
export const placeText = (place: number): string => (place >= 1 && place <= 3 ? `${MEDALS[place - 1]} ${NAMES[place - 1]}` : `#${place}`);

/** What a screen reader hears: "1st place", "2nd place", "11th place", "22nd place" (the pill's "#4" reads as "number 4"). */
export function placeLabel(place: number): string {
  const n = Math.trunc(place);
  const t = n % 100;
  const suffix = t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix} place`;
}

/** Just the mark: 🥇 🥈 🥉, then "#4"… (for tight lists). */
export const placeMark = (place: number): string => (place >= 1 && place <= 3 ? MEDALS[place - 1]! : `#${place}`);

/**
 * Places for rows already sorted best first: equal scores share a place (1, 1, 3). `winner` rows are all 1st.
 */
export function placesOf(rows: { score: number | string; winner?: boolean }[]): number[] {
  const out: number[] = [];
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    if (r.winner) out.push(1);
    else if (prev && !prev.winner && prev.score === r.score) out.push(out[i - 1]!);
    else out.push(i + 1);
  });
  return out;
}
