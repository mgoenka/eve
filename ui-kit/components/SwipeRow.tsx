import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { cx } from '../utils/cx';
import { haptic } from '../utils/haptics';
import { swipeOffset, swipeThreshold } from '../utils/swipe';

export { swipeOffset, swipeThreshold };

export interface SwipeAction {
  /** Said to screen readers and shown beside the icon while the row slides. */
  label: string;
  icon?: ReactNode;
  /** The colour behind the row as it slides, e.g. 'bg-sky-600 text-white'. */
  className?: string;
  onAction: () => void;
}

export interface SwipeRowProps {
  /** A finger moving right (from the left edge of the row) reveals and runs this. */
  right?: SwipeAction;
  /** A finger moving left runs this. */
  left?: SwipeAction;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * A list row you can swipe on a touch screen, as in mail apps (Yahoo Mail, Gmail): slide it right or left past the
 * line and let go to run that side's action; the colour and icon behind the row show what it will do, and the
 * phone ticks when it is far enough. A mouse never swipes (rows keep their hover buttons). Vertical scrolling is
 * untouched: the row only follows a finger that moves sideways first. The tap that ends a swipe doesn't click.
 * A swipe is a shortcut only: every action must also be a visible button or menu item in the row (screen readers,
 * keyboards, TV remotes, switch access and mice can't swipe), so the behind-the-row strip is hidden from them.
 *   <SwipeRow right={{ label: 'Read', icon: <MailOpen/>, className: 'bg-sky-600 text-white', onAction }} left={…}>
 *     <button …>row</button>
 *   </SwipeRow>
 */
export function SwipeRow({ right, left, disabled, className, children }: SwipeRowProps) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const locked = useRef<'x' | 'y' | null>(null);
  const armed = useRef(false);
  const swipedAt = useRef(0);
  // Where the row is now, read by pointerup: the state below may not have rendered yet after a quick flick (a
  // pointermove and its pointerup in one frame), and a stale 0 picked the other side's action.
  const offset = useRef(0);
  const [dx, setDx] = useState(0);
  const [settling, setSettling] = useState(false);

  const reset = useCallback(() => {
    start.current = null;
    locked.current = null;
    armed.current = false;
    offset.current = 0;
    setSettling(true);
    setDx(0);
  }, []);

  const onPointerDown = (e: ReactPointerEvent) => {
    if (disabled || e.pointerType === 'mouse' || (!left && !right)) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    locked.current = null;
    setSettling(false);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!locked.current) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      locked.current = Math.abs(mx) > Math.abs(my) * 1.4 ? 'x' : 'y';
      if (locked.current === 'y') { start.current = null; return; }
      try { ref.current?.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    }
    const width = ref.current?.offsetWidth ?? 360;
    const off = swipeOffset(mx, width, !!left, !!right);
    const past = Math.abs(off) >= swipeThreshold(width);
    if (past !== armed.current) { armed.current = past; if (past) haptic(8); }
    offset.current = off;
    setDx(off);
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const wasX = locked.current === 'x';
    const fire = wasX && armed.current;
    const side = offset.current > 0 ? right : offset.current < 0 ? left : undefined;
    if (wasX) swipedAt.current = Date.now();
    reset();
    if (fire && side) side.onAction();
  };

  // The click that a released swipe would send is not a tap.
  const onClickCapture = (e: ReactMouseEvent) => {
    if (Date.now() - swipedAt.current < 400) { e.preventDefault(); e.stopPropagation(); }
  };

  useEffect(() => { if (disabled) reset(); }, [disabled, reset]);

  const side = dx > 0 ? right : dx < 0 ? left : undefined;
  const width = ref.current?.offsetWidth ?? 360;
  const ready = Math.abs(dx) >= swipeThreshold(width);
  return (
    <div
      ref={ref}
      className={cx('relative overflow-hidden touch-pan-y', className)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={reset}
      onClickCapture={onClickCapture}
    >
      {side && (
        <div
          aria-hidden="true"
          className={cx('absolute inset-0 flex items-center gap-2 px-5 text-sm font-semibold', dx > 0 ? 'justify-start' : 'justify-end', side.className ?? 'bg-mg-gold text-mg-on-gold')}
        >
          <span className={cx('inline-flex items-center gap-2 transition-transform duration-150', ready ? 'scale-110' : 'scale-90 opacity-80')}>
            {side.icon}
            {side.label}
          </span>
        </div>
      )}
      <div
        className={cx('relative h-full bg-mg-bg', settling && 'transition-transform duration-200 ease-out')}
        style={dx ? { transform: `translate3d(${dx}px,0,0)` } : undefined}
        onTransitionEnd={() => setSettling(false)}
      >
        {children}
      </div>
    </div>
  );
}
