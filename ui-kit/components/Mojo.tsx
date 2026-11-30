/* generated from app-platform/ui-kit — edit there and re-sync. */
import { MOJO_MARK, formatMojo, mojoSpoken, mojoWords, splitMojoAmounts, type MojoFormatOptions, type MojoMarkWeight } from '../utils/mojo';
import type { ReactNode } from 'react';
import { cx } from '../utils/cx';

export interface MojoSignProps {
  /** 'bold' for bold text (score chips, big numbers). Default 'regular'. */
  weight?: MojoMarkWeight;
  className?: string;
}

/**
 * The Mojo mark on its own: an uppercase M with one slanted stroke, drawn as SVG (the same in every font and WebView).
 * Inherits the text colour and size and sits on the text baseline. Decorative: put the words ("mojo") in the label of
 * whatever contains it, as <Mojo> and <MojoText> do.
 */
export function MojoSign({ weight = 'regular', className }: MojoSignProps) {
  const [m, stroke] = MOJO_MARK.paths[weight];
  return (
    <svg
      viewBox={MOJO_MARK.viewBox}
      aria-hidden="true"
      focusable="false"
      className={className}
      style={{ display: 'inline-block', width: `${MOJO_MARK.widthEm}em`, height: '1em', verticalAlign: MOJO_MARK.verticalAlign, overflow: 'visible', fill: 'currentColor' }}
    >
      <path d={m} />
      <path d={stroke} />
    </svg>
  );
}

export interface MojoProps extends MojoFormatOptions {
  amount: number;
  /** Weight of the mark. Default 'regular'; use 'bold' in bold text. */
  weight?: MojoMarkWeight;
  className?: string;
}

/**
 * An amount of Mojo, e.g. [mark]1,200: the kit's uppercase-M mark (not the ₥ character, which looks like a lowercase m
 * and is missing from many fonts), so it looks the same next to any heading. Screen readers hear "1,200 mojo".
 * Inherits size and colour from its parent. Plain text (share text, titles) uses formatMojo(), which keeps ₥.
 */
export function Mojo({ amount, weight, className, ...opts }: MojoProps) {
  return (
    <span className={cx('tabular-nums whitespace-nowrap', className)} role="img" aria-label={mojoWords(amount, opts.locale)}>
      <MojoParts text={formatMojo(amount, opts)} weight={weight} />
    </span>
  );
}

export interface MojoTextProps {
  /** Any text with ₥ amounts in it: "Bet ₥50 on Crimson Red", "₥3,20,000", "Walk away with ₥20,000". */
  text: string;
  weight?: MojoMarkWeight;
  className?: string;
}

/**
 * A label or sentence whose ₥ signs are drawn as the Mojo mark (for strings built with formatMojo: card texts,
 * ladder labels, results). Text without ₥ renders as is. Screen readers hear "Bet 50 mojo on Crimson Red".
 */
export function MojoText({ text, weight, className }: MojoTextProps) {
  const s = String(text ?? '');
  if (!s.includes('₥')) return <span className={className}>{s}</span>;
  return (
    <span className={className} role="img" aria-label={mojoSpoken(s)}>
      <MojoParts text={s} weight={weight} />
    </span>
  );
}

function MojoParts({ text, weight }: { text: string; weight?: MojoMarkWeight | undefined }) {
  const w = weight ?? 'regular';
  return (
    <span aria-hidden="true">
      {splitMojoAmounts(text).map((p, i) =>
        'text' in p ? (
          <span key={i}>{p.text}</span>
        ) : (
          // nowrap: the mark never ends a line with its number on the next one.
          <span key={i} style={{ whiteSpace: 'nowrap' }}>{p.sign}<MojoSign weight={w} />{p.number}</span>
        ),
      )}
    </span>
  );
}

/**
 * For kit components that take text from games (rules items, status chips, toasts): a string with ₥ in it is drawn
 * with the Mojo mark (<MojoText>); anything else is returned unchanged.
 */
export function withMojoMark(node: ReactNode): ReactNode {
  return typeof node === 'string' && node.includes('₥') ? <MojoText text={node} /> : node;
}

export default Mojo;
