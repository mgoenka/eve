/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Room and player names (Mohit 2026-12-02): matching never depends on case ("asha" is "Asha", room "Sunny" is
 * "sunny"), and the UI shows the first character as a capital. Room codes stay lowercase on the wire (rooms.ts
 * normalises them); only what's shown is capitalised. Player names are stored with a capital first letter when
 * typed, so every screen, phone and results card shows the same thing.
 */

/** The key two names are compared by: trimmed, inner spaces collapsed, Unicode-normalised, lowercase. */
export function nameKey(name: unknown): string {
  return String(name ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** True when two names are the same name, whatever the case or extra spaces. */
export function sameName(a: unknown, b: unknown): boolean {
  const k = nameKey(a);
  return k !== '' && k === nameKey(b);
}

/**
 * The first letter as a capital, the rest as typed ("asha" → "Asha", "mcKay" → "McKay", "sunny tiger" → "Sunny tiger").
 * Leading spaces are kept (an input being typed into) and the first non-space character is the one capitalised;
 * characters with no capital (digits, emoji, Devanagari, Georgian) and names with their own inner capital
 * ("iPhone", "eBay") are left alone.
 */
export function capFirst(text: string): string {
  if (!text) return text;
  const m = /^(\s*)(.)/su.exec(text);
  if (!m) return text;
  const [, lead, first] = m;
  const rest = text.slice(lead!.length + first!.length);
  // A name typed with its own inner capitals ("iPhone", "eBay", "dJ Ravi") is kept as typed.
  if (/^\p{Ll}/u.test(first!) && /^\p{Lu}/u.test(rest)) return text;
  // Georgian has no capital letters in names (toUpperCase gives Mtavruli, an all-caps style): keep as typed.
  if (/\p{Script=Georgian}/u.test(first!)) return text;
  const up = first!.toUpperCase();
  // Some characters grow when capitalised (ß → SS): keep those as typed.
  if (up === first || [...up].length !== 1) return text;
  return lead + up + rest;
}

/**
 * capFirst for a field being typed into, one keystroke at a time. The first letter is capitalised as soon as it is
 * typed ("a" → "A", as before), but a name with its own inner capital can still be typed: "i" shows "I", and when
 * the next key is a capital ("P") the first letter goes back to what was typed ("iP" → "iPhone", "eBay", "dJ").
 * `memo` is one object per field (useCapTyped gives one): it remembers the lone letter this function capitalised.
 * Initials typed with Shift ("AJ") stay as typed: that "A" was never capitalised here.
 */
export function capTyped(next: string, memo: { capped?: string }): string {
  const was = memo.capped;
  memo.capped = undefined;
  if (was !== undefined && next.length > was.length && next.startsWith(was)) {
    const added = next.slice(was.length);
    const m = /^(\s*)(\p{Lu})$/u.exec(was);
    if (m && /^\p{Lu}/u.test(added)) {
      const typed = m[2]!.toLowerCase();
      if (typed.toUpperCase() === m[2]) return m[1]! + typed + added;
    }
  }
  const out = capFirst(next);
  if (out !== next && /^\s*\S$/u.test(out)) memo.capped = out;
  return out;
}

/** A room code as shown on screen: "sunny tiger" → "Sunny tiger". The code itself is unchanged. */
export const displayRoomName = (code: string): string => capFirst(String(code ?? ''));

/** A typed player name ready to save: spaces collapsed and trimmed, capped, first letter a capital. */
export function cleanPlayerName(raw: unknown, maxLength = 24): string {
  return capFirst(String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength));
}

/** The first item whose name matches (case-insensitive), or undefined. */
export function findByName<T>(items: Iterable<T>, name: unknown, get: (item: T) => unknown = (x) => (x as { name?: unknown }).name): T | undefined {
  const k = nameKey(name);
  if (!k) return undefined;
  for (const it of items) if (nameKey(get(it)) === k) return it;
  return undefined;
}
