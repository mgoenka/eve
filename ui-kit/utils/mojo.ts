/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Mojo (₥): the play currency of every game (Mohit, 2026-11-28). Winnings, purses, stakes and prize ladders are
 * Mojo. It is play money only: it can't be bought, sold, exchanged or turned into Sparks (the real AI credits), and
 * the rules say so. Real-world prices (Showcase's products) stay in their real currency.
 *
 * Always format through these helpers so the symbol, grouping and wording stay the same in every game.
 */

export const MOJO_NAME = 'Mojo';
/**
 * The plain-text sign: ₥ (U+20A5, MILL SIGN). On screen the kit draws its own mark instead (an uppercase M with one
 * slanted stroke, MOJO_MARK below, via <Mojo>, <MojoSign> and <MojoText>), because Unicode has no uppercase form and
 * ₥ looks like a lowercase m (and is missing from Georgia and many Android fonts). Plain text has no way to draw it,
 * so everything that leaves the screen as text keeps ₥: formatMojo() strings, share text, store listings, the rule
 * line, notifications, document titles. Screen readers never hear the sign: aria labels say "240 mojo" (mojoWords).
 */
export const MOJO_SYMBOL = '₥';

/**
 * Fonts that have ₥ (U+20A5), for apps that still print the plain-text sign on screen. Georgia, the title font, does
 * not. The kit's components don't need it any more (they draw MOJO_MARK).
 */
export const MOJO_FONT_STACK = "'Segoe UI Symbol', 'Arial Unicode MS', Arial, 'Helvetica Neue', 'Noto Sans', 'DejaVu Sans', sans-serif";

export interface MojoFormatOptions {
  /** '+₥50' for gains (and '−₥50' for losses, always). Default false. */
  signed?: boolean;
  /** Compact for tight spots: ₥1.2K, ₥3.4M. Default false. */
  compact?: boolean;
  /** Locale for digit grouping. Default: the browser's. */
  locale?: string;
}

const MINUS = '−';

export type MojoMarkWeight = 'regular' | 'bold';

/**
 * The on-screen Mojo mark: an uppercase M (flat tops, pointed middle) with one steep slanted stroke through its middle,
 * reaching a little below the baseline and above the cap height, like ₥'s stroke. Drawn as an SVG path so it looks the
 * same in every font, browser and Android WebView. Units: 1000 = 1em; the baseline is at y=800 (so the SVG sits
 * 0.2em below the text baseline: vertical-align -0.2em), the M is 0.70em tall (DM Sans' cap height) and the mark is
 * 0.76em wide including its side bearings. 'bold' has thicker strokes for bold text (score chips, big numbers).
 */
export const MOJO_MARK = (() => {
  const W = 760, CAP = 100, BASE = 800, V = 640, x0 = 70, c = W / 2;
  const r = (n: number) => Math.round(n);
  const m = (sw: number) => {
    const slope = (V - CAP) / (c - x0);
    const hw = (0.92 * sw) / Math.sin(Math.atan(slope)); // horizontal width of a diagonal with ~the stems' thickness
    const pts: Array<[number, number]> = [
      [x0, BASE], [x0, CAP], [x0 + hw, CAP], [c, V - hw * slope], [W - x0 - hw, CAP], [W - x0, CAP], [W - x0, BASE],
      [W - x0 - sw, BASE], [W - x0 - sw, CAP + sw * slope], [c, V], [x0 + sw, CAP + sw * slope], [x0 + sw, BASE],
    ];
    return 'M' + pts.map(([x, y]) => `${r(x)} ${r(y)}`).join('L') + 'Z';
  };
  // The stroke: a band from below the baseline (left of centre) to above the cap height (right of centre).
  const stroke = (w: number) => `M${r(305 - w / 2)} 960L${r(305 + w / 2)} 960L${r(455 + w / 2)} 40L${r(455 - w / 2)} 40Z`;
  return {
    viewBox: `0 0 ${W} 1000`,
    /** Width in em (the height is 1em). */
    widthEm: W / 1000,
    /** CSS vertical-align that puts the mark's baseline on the text baseline. */
    verticalAlign: '-0.2em',
    paths: { regular: [m(92), stroke(76)], bold: [m(124), stroke(98)] } as Record<MojoMarkWeight, [string, string]>,
  };
})();

/** "+₥50" → [{ text: '+' }, { sign: true }, { text: '50' }]: where the on-screen mark replaces ₥ in a string. */
export function splitMojoSign(text: string): Array<{ text: string } | { sign: true }> {
  const out: Array<{ text: string } | { sign: true }> = [];
  String(text ?? '').split(MOJO_SYMBOL).forEach((part, i) => {
    if (i > 0) out.push({ sign: true });
    if (part) out.push({ text: part });
  });
  return out;
}

/**
 * A string split into text and ₥ amounts, for drawing each amount with the mark and keeping it on one line:
 * "Win −₥400 or ₥7.1K" → [text "Win "], [amount sign "−", number "400"], [text " or "], [amount "", "7.1K"].
 * A lone ₥ (no number after it) is an amount with an empty number.
 */
export function splitMojoAmounts(text: string): Array<{ text: string } | { sign: string; number: string }> {
  const s = String(text ?? '');
  const out: Array<{ text: string } | { sign: string; number: string }> = [];
  let last = 0;
  for (const m of s.matchAll(/([+−-]?)₥([\d.,\u00a0\u202f]*\d(?:\s?(?:[KMB]|[Ll]akhs?|[Cc]rores?|[Mm]illion|[Bb]illion)\b)?)?/g)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: s.slice(last, at) });
    out.push({ sign: m[1] ?? '', number: m[2] ?? '' });
    last = at + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/**
 * A string with ₥ amounts as screen readers should hear it: "Bet ₥50, win +₥1.2K" → "Bet 50 mojo, win plus 1.2K mojo".
 * Grouped digits are kept ("₥1,200" → "1,200 mojo"); a lone ₥ becomes "mojo".
 */
export function mojoSpoken(text: string): string {
  return String(text ?? '')
    .replace(/([+−-]?)₥(\d[\d.,\u00a0\u202f]*(?:\s?(?:[KMB]|[Ll]akhs?|[Cc]rores?|[Mm]illion|[Bb]illion)\b)?)/g, (_m, sign: string, n: string) => {
      const num = n.replace(/[.,\u00a0\u202f]+$/, '');
      const rest = n.slice(num.length);
      return `${sign === '+' ? 'plus ' : sign ? 'minus ' : ''}${num} mojo${rest}`;
    })
    .replace(/₥/g, 'mojo');
}

/** ₥1,200 · −₥50 · +₥50 (signed) · ₥1.2K (compact). Non-finite values read as ₥0. */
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

/** The line every game with Mojo shows in its rules (and store listings repeat). Plain text, so it keeps ₥. */
export const MOJO_RULE_LINE = 'Mojo (₥) is play money for the game: it has no cash value and can’t be bought, sold or exchanged, or turned into Sparks.';

/** A rules-overlay section for games that use Mojo. */
export function mojoRuleSection(): { title: string; icon: string; rules: string[] } {
  return { title: 'Mojo (₥)', icon: '🪙', rules: [MOJO_RULE_LINE] };
}
