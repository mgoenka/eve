/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * The logic behind EditableNumber (the typeable number in a − n + stepper), kept free of React so it is tested.
 */

/**
 * The whole number a person typed or pasted, clamped to min…max, or null to keep the old value (empty, only a
 * sign, no digits). Reads the first number in the text: "Ɱ500" → 500, "1,000" → 1000, "1,00,000" → 100000, "abc12x" → 12,
 * "−5" (a typographic minus) → −5, "1e3" → 1, "2.6" → 3.
 */
export function parseTypedNumber(text: string, min: number, max: number): number | null {
  const t = String(text ?? '')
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
