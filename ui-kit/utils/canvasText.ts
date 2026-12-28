/**
 * Text that fits a width on a canvas (share cards, info cards), cut by whole characters: never half an emoji (a lone
 * surrogate draws as "�"), never an emoji family split, never a Devanagari vowel sign or virama left without its
 * letter ("रक्…"). Plain TS, no DOM: pass anything with measureText (a CanvasRenderingContext2D, ctx.font set).
 * Apps' own infoCard helpers (Fit, Travel, Recipe, Settlers) can use these instead of their copies.
 */
import { graphemes } from './names';

type Measure = Pick<CanvasRenderingContext2D, 'measureText'>;

/** `text` cut to fit `maxWidth` with `ellipsis` ("…"), whole characters off the end. */
export function ellipsizeToWidth(ctx: Measure, text: string, maxWidth: number, ellipsis = '\u2026'): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = graphemes(text);
  while (chars.length > 1 && ctx.measureText(chars.join('') + ellipsis).width > maxWidth) chars.pop();
  return chars.join('').trimEnd() + ellipsis;
}
