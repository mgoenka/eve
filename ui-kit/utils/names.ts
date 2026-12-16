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
  delete memo.capped;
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

/** Longest room code: short enough to read out and type on a phone. */
export const ROOM_CODE_MAX = 10;

/**
 * A typed room name as a room code: lowercase letters and digits only, no spaces, at most ROOM_CODE_MAX
 * ("Sunny Tiger 7" → "sunnytiger"). Create, rename and join all go through this, so "Comet 42" finds "comet42".
 */
export function roomCodeKey(text: unknown): string {
  return String(text ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, ROOM_CODE_MAX);
}

/** Short words every app's room names can use, next to its own theme words (all 3 to 6 letters). */
export const ROOM_WORDS_SHARED = [
  'acorn', 'amber', 'aqua', 'aspen', 'bagel', 'basil', 'bean', 'berry', 'bison', 'bloom', 'brisk', 'cedar', 'chili',
  'cloud', 'cocoa', 'comet', 'coral', 'cosmo', 'daisy', 'dingo', 'disco', 'dune', 'eagle', 'ember', 'fable', 'fern',
  'fig', 'finch', 'flare', 'fox', 'frost', 'gecko', 'ginger', 'glow', 'guava', 'hazel', 'honey', 'iris', 'ivy',
  'jade', 'jazzy', 'jelly', 'kiwi', 'koala', 'lemon', 'lime', 'lotus', 'lunar', 'mango', 'maple', 'melon', 'mint',
  'mocha', 'moose', 'nova', 'oak', 'olive', 'onyx', 'orbit', 'otter', 'owl', 'panda', 'peach', 'pearl', 'pecan',
  'pixel', 'plum', 'polar', 'poppy', 'puffin', 'quail', 'quartz', 'raven', 'river', 'robin', 'ruby', 'sage', 'salsa',
  'sky', 'sonic', 'spark', 'sprout', 'sunny', 'taco', 'tango', 'tiger', 'tulip', 'turbo', 'velvet', 'violet', 'wave',
  'willow', 'yeti', 'zebra', 'zest', 'zippy',
] as const;

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/**
 * A new random room code: a short word (the app's own theme words mixed with ROOM_WORDS_SHARED) and 2 digits,
 * "comet42", "spy17". `digits` grows when the server finds the code taken. Theme words longer than 6 letters are
 * skipped so the code stays short.
 */
export function makeRoomCode(themeWords: readonly string[] = [], digits = 2): string {
  const own = themeWords.map(roomCodeKey).filter((w) => /^[a-z]{2,6}$/.test(w));
  // About half the time the app's own word, so a room still sounds like its game.
  const word = own.length && Math.random() < 0.5 ? pick(own) : pick(ROOM_WORDS_SHARED);
  const n = Math.max(1, Math.min(4, digits));
  const num = String(Math.floor(10 ** (n - 1) + Math.random() * 9 * 10 ** (n - 1)));
  return `${word}${num}`.slice(0, ROOM_CODE_MAX);
}

/** A room code as shown on screen: "comet42" → "Comet42". The code itself is unchanged. */
export const displayRoomName = (code: string): string => capFirst(String(code ?? ''));

/**
 * Invisible characters a name never needs: zero-width spaces / joiners used as padding (U+200B, U+200C, U+2060,
 * U+FEFF), bidi overrides that flip how the rest of a screen reads (U+202A–U+202E, U+2066–U+2069), and control
 * characters; direction marks (U+200E, U+200F, U+061C) that made "Asha" and "Asha‎" two seats; and blanks that look
 * like nothing (soft hyphen U+00AD, U+180E, Hangul fillers U+115F/U+1160/U+3164/U+FFA0, braille blank U+2800), which
 * gave a seat with an empty-looking name. The emoji joiner U+200D stays ("👨‍👩‍👧").
 */
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b\u200c\u200e\u200f\u2060\u2800\u3164\uffa0\ufeff\u202a-\u202e\u2066-\u2069]/g;

/**
 * The longest start of `text` that fits in `max` UTF-16 units (what inputs' maxLength and the servers count) without
 * cutting a character in two: never half an emoji (a lone surrogate shows as "�"), and whole emoji sequences or
 * accented letters where the browser can tell (Intl.Segmenter).
 */
export function fitLength(text: string, max: number): string {
  if (text.length <= max) return text;
  const Seg = (Intl as { Segmenter?: new (l?: string, o?: { granularity: 'grapheme' }) => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter;
  const parts: Iterable<string> = Seg ? Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(text), (x) => x.segment) : Array.from(text);
  let out = '';
  for (const p of parts) {
    if (out.length + p.length > max) break;
    out += p;
  }
  return out;
}

/** A typed player name ready to save: invisible characters dropped, spaces collapsed and trimmed, capped (never mid-emoji), first letter a capital. */
export function cleanPlayerName(raw: unknown, maxLength = 24): string {
  return capFirst(fitLength(String(raw ?? '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim(), maxLength).trimEnd());
}

/** The first item whose name matches (case-insensitive), or undefined. */
export function findByName<T>(items: Iterable<T>, name: unknown, get: (item: T) => unknown = (x) => (x as { name?: unknown }).name): T | undefined {
  const k = nameKey(name);
  if (!k) return undefined;
  for (const it of items) if (nameKey(get(it)) === k) return it;
  return undefined;
}
