/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useState, type ReactNode } from 'react';
import { cx } from '../utils/cx';
import { firstUseSeen, markFirstUseSeen } from '../utils/firstUse';
import { buttonSizes, buttonVariants } from './Button';

export interface FirstUseTipProps {
  /** Stable id, unique in the app (lowercase, digits, '-'), e.g. 'spello-wheel'. */
  id: string;
  /** The help, one or two short sentences. */
  children: ReactNode;
  /** Optional bold first line. */
  title?: ReactNode;
  /** Default "Got it". */
  dismissLabel?: string;
  /** Emoji or icon (default 💡). */
  icon?: ReactNode;
  className?: string;
  onDismiss?: () => void;
}

/**
 * A one-time tip for a new player, in the flow (not a popup): shown until "Got it", then never again on this device
 * (resetFirstUseTips() shows them all again). Renders nothing until mounted, so the server-rendered page and the
 * first paint match.
 */
export function FirstUseTip({ id, children, title, dismissLabel = 'Got it', icon = '💡', className, onDismiss }: FirstUseTipProps) {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(!firstUseSeen(id)), [id]);
  if (!show) return null;
  return (
    <div role="note" className={cx('mx-auto flex w-full max-w-md items-start gap-3 rounded-mg border border-mg-gold/30 bg-mg-surface px-4 py-3 animate-fade-in', className)}>
      <span aria-hidden="true" className="mt-0.5 text-lg leading-none">{icon}</span>
      <div className="min-w-0 flex-1 text-sm leading-relaxed text-mg-text-2">
        {title ? <p className="font-semibold text-mg-text">{title}</p> : null}
        <div>{children}</div>
      </div>
      <button
        type="button"
        className={cx('relative inline-flex shrink-0 items-center justify-center font-semibold', buttonVariants.outline, buttonSizes.sm)}
        onClick={() => {
          markFirstUseSeen(id);
          setShow(false);
          onDismiss?.();
        }}
      >
        {dismissLabel}
      </button>
    </div>
  );
}

export default FirstUseTip;
