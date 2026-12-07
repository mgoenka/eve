/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * One-tap result sharing for every game (opt-in, docs/kit-features-r5.md): the results card as a picture where the
 * phone can share files (WhatsApp, Messages, Instagram…), else the same result as text with the link. The text is
 * also good on its own (a chat that strips pictures, a screen reader, the copy fallback on desktops):
 *
 *   🏆 Asha wins! · Movies · 3 rounds
 *   🥇 Asha 1,200
 *   🥈 Bob 800
 *   Can you beat this? https://trivio.mohitgoenka.com
 *
 * The bigger ShareSheet (post / story / video) stays as it is; this is for a single "Share result" button.
 */
import type { ScoreCardData } from './scoreCard';
import { renderScoreCardPng, scoreUnit } from './scoreCard';
import { placeMark, placesOf } from './places';
import { shareOrCopy, tagShareText, tagShareUrl, type ShareResult } from './share';
import { trackPulse } from './pulse';

export interface ResultShareTextOptions {
  /** Leaderboard rows in the text (default 5; the rest become "+ 3 more"). */
  maxRows?: number;
  /** Leave the link out (the share sheet adds it as its own field). */
  noUrl?: boolean;
}

const scoreOf = (score: number | string, suffix: string | undefined) =>
  typeof score === 'number' ? score.toLocaleString() + (suffix ? ' ' + scoreUnit(suffix, score) : '') : String(score);

/** The result as plain text: headline, places (🥇 🥈 🥉 #4, ties share), stats, the challenge and the link. */
export function resultShareText(data: ScoreCardData, opts: ResultShareTextOptions = {}): string {
  const max = Math.max(1, Math.min(12, Math.trunc(opts.maxRows ?? 5)));
  const rows = data.players ?? [];
  const places = placesOf(rows);
  const ranks = data.marker !== 'none';
  const lines: string[] = [[`${data.emoji || '🏆'} ${data.headline}`.trim(), data.subline].filter(Boolean).join(' · ')];
  rows.slice(0, max).forEach((p, i) => {
    lines.push(`${ranks ? placeMark(places[i]!) + ' ' : ''}${p.name}${p.ai ? ' (AI)' : ''} ${scoreOf(p.score, data.scoreSuffix)}`.trim());
  });
  if (rows.length > max) lines.push(`+ ${rows.length - max} more`);
  for (const s of (data.stats ?? []).slice(0, 3)) lines.push(`${s.label}: ${s.value}${s.who ? ` (${s.who})` : ''}`);
  const challenge = data.challenge ?? 'Can you beat this?';
  lines.push(opts.noUrl || !data.url ? challenge : `${challenge} ${data.url}`);
  return lines.join('\n');
}

function canShareFiles(file: File): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Share the result: the card picture with the text where the device can share files, else the text and link
 * (share sheet, or copied with a toast). Counts a 'share-result' use in the app's usage stats. Never throws.
 */
export async function shareResultCard(data: ScoreCardData, opts: { title?: string; fileName?: string } = {}): Promise<ShareResult> {
  trackPulse('use', 'share-result');
  const title = opts.title ?? data.app;
  const text = resultShareText(data, { noUrl: true });
  const url = data.url || undefined;
  try {
    const png = await renderScoreCardPng(data, 'post');
    const stem = opts.fileName || data.app.replace(/^Mohit's\s+/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-result';
    const file = new File([png], `${stem}.png`, { type: 'image/png' });
    if (canShareFiles(file)) {
      try {
        await navigator.share({ files: [file], title, text: tagShareText(url ? `${text} ${tagShareUrl(url)}` : text) });
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
        /* fall back to text */
      }
    }
  } catch {
    /* no canvas (old browser): text only */
  }
  return shareOrCopy({ title, text, ...(url ? { url } : {}) }, { copiedMessage: 'Result copied' });
}
