/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '../utils/cx';
import { formatUntil, msUntilNextDay } from '../utils/daily';

export interface NextDailyCountdownProps {
  /** Default "Next daily in". */
  label?: string;
  /** Shown once the new day has started (e.g. a "Play today's" button). Default "A new daily is ready." */
  ready?: ReactNode;
  /** Called once when the new day starts while the page is open. */
  onReady?: () => void;
  className?: string;
}

/**
 * "Next daily in 5h 12m" under a finished daily (the player's own midnight), a reason to come back tomorrow. Updates
 * every 30 s (no animation; screen readers read it once, not every tick); pair it with DailyReminderPrompt.
 */
export function NextDailyCountdown({ label = 'Next daily in', ready, onReady, className }: NextDailyCountdownProps) {
  const [start] = useState(() => Date.now());
  const [left, setLeft] = useState(() => msUntilNextDay());
  const [done, setDone] = useState(false);
  // The latest onReady (the effect runs once; an app's handler that closes over state must not go stale).
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  useEffect(() => {
    const end = start + msUntilNextDay(new Date(start));
    const tick = () => {
      const ms = end - Date.now();
      if (ms <= 0) {
        setDone(true);
        readyRef.current?.();
        return true;
      }
      setLeft(ms);
      return false;
    };
    if (tick()) return;
    const t = setInterval(() => { if (tick()) clearInterval(t); }, 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);
  if (done) return <div className={cx('text-center text-sm text-mg-text-2', className)}>{ready ?? 'A new daily is ready.'}</div>;
  return (
    <p className={cx('text-center text-sm text-mg-muted', className)}>
      {label} <span className="font-semibold tabular-nums text-mg-text-2">{formatUntil(left)}</span>
    </p>
  );
}

export default NextDailyCountdown;
