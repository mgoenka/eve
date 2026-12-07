/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useRef, useState } from 'react';
import type { ScoreCardData, ScoreCardFormat, ScoreCardPlayer } from '../utils/scoreCard';
import { SCORE_CARD_SIZES, drawScoreCard, scoreCardAccent, scoreCardRowBoxes, scoreVideoDuration } from '../utils/scoreCard';
import { cx } from '../utils/cx';
import { reportToScorer } from '../utils/scorerFeed';
import { trackGamePulse } from '../utils/pulse';
import { placesOf, placeText } from '../utils/places';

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

const reducedMotion = () =>
  (typeof document !== 'undefined' && document.documentElement.dataset.reduceMotion === 'true') ||
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * The game-over screen's results: the share card drawn live (winner in their own color, leaderboard and the
 * named highlight stats), with the reveal animation. Sized to fit: full width on phones, at most ~68vh tall.
 * Screen readers get the same content as text.
 */
export function ResultsCard({ data, format = 'post', animate = true, report = true, onPlayerClick, playerLabel, className }: ResultsCardProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [boxes, setBoxes] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  const { w, h } = SCORE_CARD_SIZES[format];
  // Re-renders often hand over an equal but new data object (a sync, a socket tick): only a real change replays the reveal.
  const key = JSON.stringify(data);
  const stable = useRef(data);
  if (JSON.stringify(stable.current) !== key) stable.current = data;
  const shown = stable.current;

  useEffect(() => {
    if (report) reportToScorer(shown);
  }, [shown, report]);

  // Anonymous usage count: one finished game (every screen of a party game shares one fingerprint).
  useEffect(() => {
    trackGamePulse(shown);
  }, [shown]);

  // Where the rows sit (canvas pixels), for the name buttons. Measured with the card's own context and fonts.
  const clickable = !!onPlayerClick;
  useEffect(() => {
    const ctx = clickable ? ref.current?.getContext('2d') : null;
    setBoxes(ctx ? scoreCardRowBoxes(ctx, shown, format) : []);
  }, [shown, format, clickable]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (!animate || reducedMotion()) {
      drawScoreCard(ctx, shown, format, Infinity);
      return;
    }
    let raf = 0;
    const total = scoreVideoDuration(shown) - 1.5;
    const t0 = performance.now();
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= total || document.hidden) {
        drawScoreCard(ctx, shown, format, Infinity);
        return;
      }
      drawScoreCard(ctx, shown, format, t);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [shown, format, animate]);

  const accent = scoreCardAccent(data);
  const places = placesOf(data.players || []);
  const summary = [
    data.headline,
    data.subline,
    ...(data.players || []).map((p, i) => `${data.marker === 'none' ? '' : placeText(places[i]!) + ' '}${p.name}${p.ai ? ' (AI)' : ''}: ${typeof p.score === 'number' ? p.score.toLocaleString() + (data.scoreSuffix ? ' ' + data.scoreSuffix : '') : p.score}${p.note ? ', ' + p.note : ''}`),
    ...(data.stats || []).map((s) => `${s.label}: ${s.value}${s.who ? ' (' + s.who + ')' : ''}`),
  ].filter(Boolean).join('. ');

  return (
    <figure className={cx('relative mx-auto w-full', className)} style={{ maxWidth: `min(100%, calc(68vh * ${w / h}))` }}>
      <canvas
        ref={ref}
        width={w}
        height={h}
        role="img"
        aria-label={summary}
        className="block h-auto w-full rounded-2xl border shadow-mg-card"
        style={{ aspectRatio: `${w} / ${h}`, borderColor: /^#[0-9a-f]{6}$/i.test(accent) ? accent + '55' : undefined }}
      />
      {onPlayerClick
        ? boxes.map((b, i) => {
            const p = (shown.players || [])[i];
            if (!p) return null;
            return (
              <button
                key={i}
                type="button"
                aria-label={playerLabel ? playerLabel(p) : `Edit ${p.name}`}
                title={playerLabel ? playerLabel(p) : `Edit ${p.name}`}
                onClick={() => onPlayerClick(i, p)}
                className="absolute cursor-pointer rounded-[1.5%] bg-transparent transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mg-gold"
                style={{ left: `${(b.x / w) * 100}%`, top: `${(b.y / h) * 100}%`, width: `${(b.w / w) * 100}%`, height: `${(b.h / h) * 100}%` }}
              />
            );
          })
        : null}
    </figure>
  );
}

export default ResultsCard;
