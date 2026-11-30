/* generated from app-platform/ui-kit — edit there and re-sync. */
import type { ReactNode } from 'react';
import { MOJO_SYMBOL, formatMojo, mojoSpoken, mojoWords, splitMojoAmounts, type MojoFormatOptions, type MojoMarkWeight } from '../utils/mojo';
import { cx } from '../utils/cx';

export interface MojoSignProps {
  /** Kept for older call sites; the sign follows the surrounding text's weight. */
  weight?: MojoMarkWeight;
  className?: string;
}

/** The Mojo sign on its own (Ɱ, a real character). Decorative: put the words ("mojo") in the surrounding label. */
export function MojoSign({ className }: MojoSignProps) {
  return <span aria-hidden="true" className={className}>{MOJO_SYMBOL}</span>;
}

export interface MojoProps extends MojoFormatOptions {
  amount: number;
  /** Kept for older call sites; the sign follows the surrounding text's weight. */
  weight?: MojoMarkWeight;
  className?: string;
}

/**
 * An amount of Mojo, e.g. Ɱ1,200, kept on one line. Screen readers hear "1,200 mojo". Inherits size, weight and
 * colour. The same text as formatMojo(), which share text, titles and notifications use.
 */
export function Mojo({ amount, weight: _weight, className, ...opts }: MojoProps) {
  return (
    <span className={cx('tabular-nums whitespace-nowrap', className)} role="img" aria-label={mojoWords(amount, opts.locale)}>
      <span aria-hidden="true">{formatMojo(amount, opts)}</span>
    </span>
  );
}

export interface MojoTextProps {
  /** Any text with Mojo amounts in it: "Bet Ɱ50 on Crimson Red", "Ɱ3,20,000", "Walk away with Ɱ20,000". */
  text: string;
  weight?: MojoMarkWeight;
  className?: string;
}

/**
 * A label or sentence with Mojo amounts (strings built with formatMojo: card texts, ladder labels, results): each
 * amount stays on one line with its sign, an older saved ₥ shows as Ɱ, and screen readers hear "Bet 50 mojo on
 * Crimson Red". Text without a sign renders as is.
 */
export function MojoText({ text, className }: MojoTextProps) {
  const s = String(text ?? '');
  if (!/[Ɱ₥]/.test(s)) return <span className={className}>{s}</span>;
  return (
    <span className={className} role="img" aria-label={mojoSpoken(s)}>
      <span aria-hidden="true">
        {splitMojoAmounts(s).map((p, i) =>
          'text' in p ? (
            <span key={i}>{p.text}</span>
          ) : (
            <span key={i} style={{ whiteSpace: 'nowrap' }}>{p.sign}{MOJO_SYMBOL}{p.number}</span>
          ),
        )}
      </span>
    </span>
  );
}

/**
 * For kit components that take text from games (rules items, status chips, toasts): a string with a Mojo amount is
 * drawn with <MojoText> (amounts never wrap, screen readers hear "mojo"); anything else is returned unchanged.
 */
export function withMojoMark(node: ReactNode): ReactNode {
  return typeof node === 'string' && /[Ɱ₥]/.test(node) ? <MojoText text={node} /> : node;
}

export default Mojo;
