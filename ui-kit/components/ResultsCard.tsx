/* generated from app-platform/ui-kit — edit there and re-sync. */
import { Suspense } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { cx } from '../utils/cx';
import { SCORE_CARD_SIZES, scoreCardAccent } from '../utils/scoreCard';
import type { ScoreCardData, ScoreCardFormat, ScoreCardPlayer } from '../utils/scoreCard';

export interface ResultsCardProps {
  /** The same data the share sheet uses: the final screen is the share card itself. */
  data: ScoreCardData;
  /** 'post' (4:5, default) or 'story' (9:16). */
  format?: ScoreCardFormat;
  /** Play the reveal animation once when it mounts (skipped with reduced motion). Default true. */
  animate?: boolean;
  /** Send the result to Mohit's Scorer when Mohit played (see utils/scorerFeed). Default true. */
  report?: boolean;
  /**
   * Tap a name on the card (host screens): each drawn row becomes a button, e.g. to open the app's rename + colour
   * editor (tap-to-edit, like the player lists). `index` is the row in data.players. Rows folded into "+ N more"
   * have no button. Without it the card is an image only, as before.
   */
  onPlayerClick?: (index: number, player: ScoreCardPlayer) => void;
  /** The row buttons' accessible name. Default "Edit <name>". */
  playerLabel?: (player: ScoreCardPlayer) => string;
  className?: string;
}

const loadImpl = () => import('./ResultsCardImpl');
const ResultsCardImpl = /* @__PURE__ */ lazyWithRetry(loadImpl);
let preloaded = false;

/**
 * Starts loading the card's body, painter and QR encoder in the background (once per page), e.g. when a game starts,
 * so the game-over card draws with no wait. Optional: without it the card loads when it first shows.
 */
export function preloadResultsCard(): void {
  if (preloaded) return;
  preloaded = true;
  // A warm-up only: a failed preload (offline, mid-game) must never reload the page; the card's own load retries.
  void loadImpl().catch(() => { preloaded = false; });
}

/**
 * The game-over screen's results: the share card drawn live (winner in their own color, leaderboard and the
 * named highlight stats), with the reveal animation. Sized to fit: full width on phones, at most ~68vh tall.
 * Screen readers get the same content as text.
 *
 * The card's body, painter and QR encoder are their own chunk (ResultsCardImpl.tsx), loaded when the card first shows
 * (a few ms from the service worker); meanwhile the same-sized frame holds its place, so nothing moves.
 */
export function ResultsCard(props: ResultsCardProps) {
  const { w, h } = SCORE_CARD_SIZES[props.format ?? 'post'];
  const accent = scoreCardAccent(props.data);
  const frame = (
    <figure className={cx('relative mx-auto w-full', props.className)} style={{ maxWidth: `min(100%, calc(68vh * ${w / h}))` }}>
      <div className="block h-auto w-full rounded-2xl border shadow-mg-card" style={{ aspectRatio: `${w} / ${h}`, borderColor: /^#[0-9a-f]{6}$/i.test(accent) ? accent + '55' : undefined }} />
    </figure>
  );
  return (
    <Suspense fallback={frame}>
      <ResultsCardImpl {...props} />
    </Suspense>
  );
}

/** The same component (the kit's ResultsCard is lazy itself), for apps that had their own LazyResultsCard. */
export const LazyResultsCard = ResultsCard;

export default ResultsCard;
