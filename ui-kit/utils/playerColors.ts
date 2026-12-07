/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Colour-blind friendly player colours (opt-in, docs/kit-features-r5.md). The Okabe–Ito set, which stays apart for
 * red-green (protan, deutan) and blue-yellow (tritan) colour vision, with grey in place of its black so every colour
 * shows on the dark background. A game that opts in takes its player / team colours from playerPalette(): its own
 * colours normally, these when the player turned on "Colour-blind friendly colours" (SettingsSheet show.colorBlind).
 * PLAYER_MARKS pairs each colour with a shape, so colour is never the only way to tell players apart.
 */
import { getSettings } from './settingsStore';

export interface SafeColor {
  /** Hex colour. */
  value: string;
  /** Its name, for the colour picker's labels (EditablePlayerName takes { value, label } options as they are). */
  label: string;
  /** Text that reads on a chip of this colour (dark or white, ≥ 4.5:1). */
  onColor: string;
}

/**
 * In the order to hand out (the most distinct first). Every one is ≥ 3:1 on the kit background (#0a0a0b), as WCAG
 * asks of bars, chips and outlines; all but Blue (3.8:1) also pass 4.5:1 for text.
 */
export const COLOR_BLIND_SAFE: readonly SafeColor[] = Object.freeze([
  { value: '#E69F00', label: 'Orange', onColor: '#0a0a0b' },
  { value: '#56B4E9', label: 'Sky blue', onColor: '#0a0a0b' },
  { value: '#009E73', label: 'Green', onColor: '#0a0a0b' },
  { value: '#F0E442', label: 'Yellow', onColor: '#0a0a0b' },
  { value: '#0072B2', label: 'Blue', onColor: '#ffffff' },
  { value: '#D55E00', label: 'Red orange', onColor: '#0a0a0b' },
  { value: '#CC79A7', label: 'Pink', onColor: '#0a0a0b' },
  { value: '#BBBBBB', label: 'Grey', onColor: '#0a0a0b' },
]);

/** A shape per player (same order as the colours): show it next to the colour where players are told apart. */
export const PLAYER_MARKS = Object.freeze(['●', '▲', '■', '◆', '★', '✚', '♥', '♣']);

/** The mark for player `i` (wraps). */
export const playerMark = (i: number): string => PLAYER_MARKS[((Math.trunc(i) % PLAYER_MARKS.length) + PLAYER_MARKS.length) % PLAYER_MARKS.length]!;

/** Is "Colour-blind friendly colours" on (this device)? */
export const colorBlindOn = (): boolean => getSettings().colorBlind === true;

/**
 * The palette to use now: the app's own `palette` (hex strings), or the safe colours when the player turned the
 * setting on. With `length` the result has that many entries (wrapping), so player i always has a colour.
 */
export function playerPalette(palette: readonly string[], length?: number): string[] {
  const base = colorBlindOn() || palette.length === 0 ? COLOR_BLIND_SAFE.map((c) => c.value) : [...palette];
  if (length === undefined) return base;
  return Array.from({ length: Math.max(0, Math.trunc(length)) }, (_, i) => base[i % base.length]!);
}

/**
 * A colour a player picked from the app's palette, shown under the setting: the safe colour in the same slot (so
 * player 1 stays player 1's colour), or the colour itself when the setting is off or it isn't in the palette.
 */
export function shownPlayerColor(color: string, palette: readonly string[]): string {
  if (!colorBlindOn()) return color;
  const i = palette.findIndex((c) => c.toLowerCase() === String(color).toLowerCase());
  return i >= 0 ? COLOR_BLIND_SAFE[i % COLOR_BLIND_SAFE.length]!.value : color;
}
