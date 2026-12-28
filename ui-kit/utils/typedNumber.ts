/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * The logic behind EditableNumber (the typeable number in a − n + stepper), kept free of React so it is tested.
 */

/** Zero of each run of ten decimal digits other than 0–9 a keyboard may type (Arabic-Indic, Devanagari, Bengali,
 * Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, Sinhala, Thai, Lao, Tibetan, Myanmar, Khmer,
 * Mongolian, full-width). */
const DIGIT_ZEROS = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x1090, 0x17e0, 0x1810, 0xff10];

/** "१२३" (a Hindi keyboard's digits), "١٢" or "１２" as "123", "12": every decimal digit as 0–9. */
export function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (d) => {
    const c = d.codePointAt(0)!;
    for (const z of DIGIT_ZEROS) if (c >= z && c <= z + 9) return String(c - z);
    return d;
  });
}

/**
 * The whole number a person typed or pasted, clamped to min…max, or null to keep the old value (empty, only a
 * sign, no digits). Reads the first number in the text: "Ɱ500" → 500, "1,000" → 1000, "1,00,000" → 100000, "abc12x" → 12,
 * "−5" (a typographic minus) → −5, "1e3" → 1, "2.6" → 3, "१२" (Devanagari digits, a Hindi keyboard) → 12.
 */
export function parseTypedNumber(text: string, min: number, max: number): number | null {
  const t = asciiDigits(String(text ?? ''))
    .replace(/[−‒–—﹣－]/g, '-')
    // Indian grouping (lakh/crore: "1,00,000", what formatMojo writes for en-IN) before the groups of three.
    .replace(/(?<![\d,])\d{1,3}(?:,\d{2})+,\d{3}(?!\d)/g, (g) => g.replace(/,/g, ''))
    .replace(/(\d)[,  ' _](?=\d{3}(?!\d))/g, '$1');
  const m = /-?\d+(?:\.\d+)?|-?\.\d+/.exec(t);
  if (!m) return null;
  const n = Number(m[0]);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * The draft being typed, read synchronously. Enter commits then blurs the field (the blur must not commit a
 * second time), and Escape cancels then blurs (the blur must not commit what was typed): React state set in the
 * key handler is not visible yet when the blur handler runs, so the component keeps the draft here too.
 */
export function createNumberDraft() {
  let draft: string | null = null;
  return {
    /** Start or update the draft. */
    set(text: string) { draft = text; },
    get(): string | null { return draft; },
    /** The draft to commit, once: later calls (the blur after Enter) get null. */
    take(): string | null { const d = draft; draft = null; return d; },
    /** Drop the draft (Escape): the blur that follows commits nothing. */
    cancel() { draft = null; },
  };
}

/**
 * Whether Escape belongs to the field (it puts the old number back) rather than to the dialog around it: only while
 * a draft differs from the value. Focusing the field alone (the first field of a dialog) must not cost a second
 * Escape to close the dialog.
 */
export function draftOwnsEscape(draft: string | null, value: number): boolean {
  return draft !== null && draft !== String(value);
}
