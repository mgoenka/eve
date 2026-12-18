/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Share cards: a branded results image (and a short animated video where the browser can record MP4),
 * drawn entirely on the device with <canvas>. Nothing is uploaded. Used by ShareSheet; games pass a
 * ScoreCardData describing the result and everyone's score, plus a promo footer for the app.
 *
 * This module is the light part (types, sizes, score text, accent, footer text) that app screens import; the canvas
 * painter and the QR encoder are in scoreCardDraw.ts, loaded only with the results card and the share sheet.
 */
import { nativePlatform } from './native';

export interface ScoreCardPlayer {
  name: string;
  /** Number (counted up in the video) or preformatted text such as "$1,200" or "12 / 15". */
  score: number | string;
  /** Team / player color (any CSS color). */
  color?: string;
  /** Shows a small "AI" tag. */
  ai?: boolean;
  /** Highlights the row with a crown. Defaults to the first row when no row is marked. */
  winner?: boolean;
  /** Small text under the name, e.g. "Fast Money: 212". */
  note?: string;
}

export interface ScoreCardStat {
  label: string;
  value: string;
  /** Who earned it, e.g. "Mohit" for "Best spin". Drawn under the value in `whoColor` (or the card accent). */
  who?: string;
  /** That player's color (hex). */
  whoColor?: string;
}

export interface ScoreCardData {
  /** "Mohit's Faceoff" */
  app: string;
  /** Where to play, e.g. "https://faceoff.mohitgoenka.com". Shown in the footer and encoded in the QR code. */
  url: string;
  /** Brand accent. Default gold #f5c542. The card is themed in the winner's color instead when the winning row has a
   *  hex `color` (set `winnerTheme: false` to keep the brand accent). */
  accent?: string;
  /** Theme the card in the winner's color (background glow, medal, highlights). Default true. */
  winnerTheme?: boolean;
  /** Big line, e.g. "Team Blue wins!" or "You reached $1,000,000". */
  headline: string;
  /** Line under the headline, e.g. "Movies theme · 3 rounds". */
  subline?: string;
  /** Leaderboard rows, already in the order to show (winner first). Up to 8 are drawn. */
  players?: ScoreCardPlayer[];
  /** Suffix after numeric scores, e.g. "pts" (common units turn singular for ±1 by themselves: "1 pt"). */
  scoreSuffix?: string;
  /** The suffix for a score of ±1 when it isn't one of the common units, e.g. "bingo" for "bingos". */
  scoreSuffixOne?: string;
  /** Up to 6 small stat tiles (two rows of 3 past 4), e.g. { label: 'Best spin', value: '$2,500', who: 'Mohit' }. */
  stats?: ScoreCardStat[];
  /** Emoji in the medal at the top. Default 🏆. */
  emoji?: string;
  /** Promo question in the footer. Default "Can you beat this?". */
  challenge?: string;
  /** Adds "Also on Google Play" to the footer. Default true (never inside the iOS app: Apple doesn't allow it). */
  playStore?: boolean;
  /** Footer call to action before the host. Default "Play free at" (apps: "Free at", "Cook free at"…); see ctaText. */
  cta?: string;
  /** Row markers: 'rank' (🥇 🥈 🥉, then #4…; ties share a place) or 'none'. Default 'rank'. */
  marker?: 'rank' | 'none';
}

export type ScoreCardFormat = 'post' | 'story';

export const SCORE_CARD_SIZES: Record<ScoreCardFormat, { w: number; h: number }> = {
  post: { w: 1080, h: 1350 },
  story: { w: 1080, h: 1920 },
};

/** "1 pt", "12 pts", "Pending": a player's score as the card, its alt text and the share text say it. */
export function scoreText(score: number | string, data: Pick<ScoreCardData, 'scoreSuffix' | 'scoreSuffixOne'>): string {
  if (typeof score !== 'number') return String(score);
  return score.toLocaleString() + (data.scoreSuffix ? ' ' + scoreUnit(data.scoreSuffix, score, data.scoreSuffixOne) : '');
}

/** "1 pt", "2 pts": the singular of the common score units when the value is ±1 (cards said "1 pts"). */
const SINGULAR: Record<string, string> = { pts: 'pt', points: 'point', wins: 'win', rounds: 'round', games: 'game', words: 'word', clues: 'clue', stars: 'star', hands: 'hand', tricks: 'trick' };
export function scoreUnit(suffix: string, value: number, one?: string): string {
  if (Math.abs(value) !== 1) return suffix;
  if (one) return one;
  const own = (k: string) => (Object.hasOwn(SINGULAR, k) ? SINGULAR[k] : undefined);
  return own(suffix) ?? own(suffix.toLowerCase()) ?? suffix;
}

export const isHex = (c: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim());

/** The card's theme color: the winner's (hex) color when there is one, else the brand accent, else gold. */
export function scoreCardAccent(data: ScoreCardData): string {
  if (data.winnerTheme !== false) {
    const rows = data.players || [];
    const win = rows.find((p) => p.winner) || (data.marker !== 'none' ? rows[0] : undefined);
    if (win?.color && isHex(win.color)) return win.color;
  }
  return data.accent || '#f5c542';
}

/** MP4 is what Instagram, Facebook and WhatsApp accept; returns the best supported MP4 type, else null. */
export function scoreVideoMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return null;
  const types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'];
  for (const t of types) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      /* ignore */
    }
  }
  return null;
}

/** Duration of the recorded clip in seconds (reveal + hold). */
export function scoreVideoDuration(data: ScoreCardData): number {
  const rows = Math.min(8, data.players?.length ?? 0);
  return Math.min(7, 2.6 + rows * 0.28 + 2);
}

/** "Also on Google Play" in the card footer: unless the app turned it off, and never inside the iOS app. */
/**
 * The footer's call to action. The Android apps are paid, so inside a native app "free" is dropped ("Play free at" →
 * "Play at", "Keep score free at" → "Keep score at", "Free boards at" → "Boards at", "Free at" → "Get it at").
 */
export function ctaText(cta: string | undefined, native: boolean = nativePlatform() !== null): string {
  const text = cta || 'Play free at';
  if (!native) return text;
  const out = text.replace(/\bfree\s+/i, '').trim();
  if (/^at\b/i.test(out)) return 'Get it ' + out.toLowerCase();
  return out.charAt(0).toUpperCase() + out.slice(1);
}

export function showsPlayFooter(data: { playStore?: boolean }, platform: 'android' | 'ios' | null = nativePlatform()): boolean {
  return data.playStore !== false && platform !== 'ios';
}
