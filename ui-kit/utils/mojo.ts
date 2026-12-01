/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Mojo (Ɱ): the play currency of every game (Mohit, 2026-11-28). Winnings, purses, stakes and prize ladders are
 * Mojo. It is play money only: it can't be bought, sold, exchanged or turned into Sparks (the real AI credits), and
 * the rules say so. Real-world prices (Showcase's products) stay in their real currency.
 *
 * Always format through these helpers so the symbol, grouping and wording stay the same in every game.
 */

export const MOJO_NAME = 'Mojo';
/**
 * The Mojo sign: Ɱ (U+2C6E, LATIN CAPITAL LETTER M WITH HOOK), picked by Mohit on 2026-11-30 over the earlier ₥
 * (U+20A5) and a drawn mark: a real Unicode character, so the same sign shows on screen, in notifications, share text,
 * store listings and document titles. It is in Android's system font (checked in an Android 16 notification) and in
 * Chrome's fallback fonts; the games' own fonts (Syne, DM Sans) don't carry it, so it comes from the system font.
 * Screen readers never hear the sign: aria labels say "240 mojo" (mojoWords, mojoSpoken).
 */
export const MOJO_SYMBOL = 'Ɱ';
/** The sign used until 2026-11-30. Text saved before then may still hold it; the readers below accept both. */
export const MOJO_LEGACY_SYMBOL = '₥';

/** Where the sign comes from: the system font (the games' fonts don't have it). Optional; HTML falls back anyway. */
export const MOJO_FONT_STACK = 'system-ui, sans-serif';

/** A string with any older ₥ signs turned into Ɱ (for text saved before the switch). */
export function withMojoSymbol(text: string): string {
  return String(text ?? '').replace(/₥/g, MOJO_SYMBOL);
}

export interface MojoFormatOptions {
  /** '+Ɱ50' for gains (and '−Ɱ50' for losses, always). Default false. */
  signed?: boolean;
  /** Compact for tight spots: Ɱ1.2K, Ɱ3.4M. Default false. */
  compact?: boolean;
  /** Locale for digit grouping. Default: the browser's. */
  locale?: string;
}

const MINUS = '−';

/** Accepted by <Mojo>, <MojoText> and <MojoSign> for older call sites; the sign follows the text's own weight. */
export type MojoMarkWeight = 'regular' | 'bold';

/** "+Ɱ50" → [{ text: '+' }, { sign: true }, { text: '50' }]: where the signs are in a string (either sign). */
export function splitMojoSign(text: string): Array<{ text: string } | { sign: true }> {
  const out: Array<{ text: string } | { sign: true }> = [];
  String(text ?? '').split(/[Ɱ₥]/).forEach((part, i) => {
    if (i > 0) out.push({ sign: true });
    if (part) out.push({ text: part });
  });
  return out;
}

/**
 * A string split into text and Ɱ amounts, so each amount stays on one line with its sign:
 * "Win −Ɱ400 or Ɱ7.1K" → [text "Win "], [amount sign "−", number "400"], [text " or "], [amount "", "7.1K"].
 * A lone Ɱ (no number after it) is an amount with an empty number.
 */
export function splitMojoAmounts(text: string): Array<{ text: string } | { sign: string; number: string }> {
  const s = String(text ?? '');
  const out: Array<{ text: string } | { sign: string; number: string }> = [];
  let last = 0;
  for (const m of s.matchAll(/([+−-]?)[Ɱ₥]([\d.,\u00a0\u202f]*\d(?:\s?(?:[KMB]|[Ll]akhs?|[Cc]rores?|[Mm]illion|[Bb]illion)\b)?)?/g)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: s.slice(last, at) });
    out.push({ sign: m[1] ?? '', number: m[2] ?? '' });
    last = at + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/**
 * A string with Ɱ amounts as screen readers should hear it: "Bet Ɱ50, win +Ɱ1.2K" → "Bet 50 mojo, win plus 1.2K mojo".
 * Grouped digits are kept ("Ɱ1,200" → "1,200 mojo"); a lone Ɱ becomes "mojo".
 */
export function mojoSpoken(text: string): string {
  return String(text ?? '')
    .replace(/([+−-]?)[Ɱ₥](\d[\d.,\u00a0\u202f]*(?:\s?(?:[KMB]|[Ll]akhs?|[Cc]rores?|[Mm]illion|[Bb]illion)\b)?)/g, (_m, sign: string, n: string) => {
      const num = n.replace(/[.,\u00a0\u202f]+$/, '');
      const rest = n.slice(num.length);
      return `${sign === '+' ? 'plus ' : sign ? 'minus ' : ''}${num} mojo${rest}`;
    })
    .replace(/[Ɱ₥]/g, 'mojo');
}

/** Ɱ1,200 · −Ɱ50 · +Ɱ50 (signed) · Ɱ1.2K (compact). Non-finite values read as Ɱ0. */
export function formatMojo(amount: number, opts: MojoFormatOptions = {}): string {
  const n = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(n);
  let digits: string;
  if (opts.compact && abs >= 1000) {
    const [v, s] = abs >= 1e9 ? [abs / 1e9, 'B'] : abs >= 1e6 ? [abs / 1e6, 'M'] : [abs / 1e3, 'K'];
    digits = `${(Math.floor(v * 10) / 10).toLocaleString(opts.locale, { maximumFractionDigits: 1 })}${s}`;
  } else {
    digits = abs.toLocaleString(opts.locale);
  }
  const sign = n < 0 ? MINUS : opts.signed && n > 0 ? '+' : '';
  return `${sign}${MOJO_SYMBOL}${digits}`;
}

/** "1 mojo" / "240 mojo" (Mojo doesn't take a plural s), for sentences and screen readers. */
export function mojoWords(amount: number, locale?: string): string {
  const n = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${n < 0 ? 'minus ' : ''}${Math.abs(n).toLocaleString(locale)} mojo`;
}

/** The line every game with Mojo shows in its rules (and store listings repeat). */
export const MOJO_RULE_LINE = 'Mojo (Ɱ) is play money for the game: it has no cash value and can’t be bought, sold or exchanged, or turned into Sparks.';

/** A rules-overlay section for games that use Mojo. */
export function mojoRuleSection(): { title: string; icon: string; rules: string[] } {
  return { title: 'Mojo (Ɱ)', icon: 'Ɱ', rules: [MOJO_RULE_LINE] };
}
