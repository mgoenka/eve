import type { CSSProperties } from 'react';
import { cx } from '../utils/cx';
import { placeLabel, placeText } from '../utils/places';

export { MEDALS, placeLabel, placeMark, placesOf, placeText } from '../utils/places';
/** Gold, silver and bronze behind the medal (the Buzzer style). */
const FILLS = ['var(--color-mg-gold)', '#c0c0c0', '#cd7f32'];

/**
 * A player's place as the pill on top of their card: gold, silver and bronze with the medal for the top three,
 * a plain "#4" after that. Put it in a `relative` card; by default it sits on the card's top edge.
 *
 *   <li className="relative …"><RankBadge rank={2} /> …</li>
 */
export function RankBadge({ rank, className, style, inline }: { rank: number; className?: string; style?: CSSProperties; inline?: boolean }) {
  const medal = rank >= 1 && rank <= 3;
  return (
    <span
      className={cx(
        'px-2.5 py-0.5 rounded-full text-mg-2xs font-black shadow-lg whitespace-nowrap',
        !inline && 'absolute -top-3 left-1/2 -translate-x-1/2',
        className,
      )}
      style={{
        backgroundColor: medal ? FILLS[rank - 1] : 'var(--color-mg-surface-2)',
        color: medal ? 'var(--color-mg-bg)' : 'var(--color-mg-text)',
        border: medal ? 'none' : '1px solid rgba(255,255,255,0.15)',
        ...style,
      }}
    >
      <span aria-hidden="true">{placeText(rank)}</span>
      <span className="sr-only">{placeLabel(rank)}</span>
    </span>
  );
}
