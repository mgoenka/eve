// Typed numbers on the planner form (party size, budget): a field can be emptied while typing a new value, and
// what is kept is always a whole number inside the range.

/** The value while typing: a whole number inside [min, max], or null (empty, partial or out of range: keep the old). */
export function typedNumber(text: string, min: number, max: number): number | null {
  if (!/^\d{1,6}$/.test(text.trim())) return null;
  const n = parseInt(text, 10);
  return n >= min && n <= max ? n : null;
}

/** The value when the field is left: clamped into range; empty or unreadable keeps `current`. */
export function settledNumber(text: string, current: number, min: number, max: number): number {
  const t = text.trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return current;
  return Math.min(max, Math.max(min, Math.round(Number(t))));
}
