/** The maths of components/SwipeRow.tsx and the listeners of hooks/useSwipeNav.ts (plain TS, so tests and other code can use it). */
import { haptic } from './haptics';

/** How far a row must slide to count: 30% of its width, at least 64 px and at most 120 px. */
export function swipeThreshold(width: number): number {
  return Math.min(120, Math.max(64, width * 0.3));
}

/** Where the row sits for a finger `dx` away: 1:1 up to the threshold, then a third as fast (a soft stop). */
export function swipeOffset(dx: number, width: number, hasLeft: boolean, hasRight: boolean): number {
  if ((dx > 0 && !hasRight) || (dx < 0 && !hasLeft)) return 0;
  const t = swipeThreshold(width);
  const a = Math.abs(dx);
  return Math.sign(dx) * (a <= t ? a : t + (a - t) / 3);
}

/** Edge strip left to the phone's own Back gesture (Android, iOS). */
const EDGE_PX = 24;

function scrollsSideways(el: Element | null, stop: Element): boolean {
  for (let n = el; n && n !== stop; n = n.parentElement) {
    const s = getComputedStyle(n);
    if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true;
  }
  return false;
}

/**
 * hooks/useSwipeNav's touch listeners on `el` (see there). `cbs` is read at each touch, so the callbacks may change
 * without re-attaching. Returns the function that takes them off (and puts the page back).
 */
export function attachSwipeNav(el: HTMLElement, cbs: () => { onNext?: (() => void) | undefined; onPrev?: (() => void) | undefined }): () => void {
  let start: { x: number; y: number; t: number } | null = null;
  let lock: 'x' | 'y' | null = null;
  let dx = 0;
  let timer: number | undefined;
  const set = (x: number, animate: boolean) => {
    el.style.transition = animate ? 'transform 180ms ease-out' : '';
    el.style.transform = x ? `translate3d(${x}px,0,0)` : '';
  };
  const down = (e: TouchEvent) => {
    // A second finger mid-swipe: put the page back (it stayed shifted before).
    if (start && lock === 'x') set(0, true);
    start = null;
    lock = null;
    dx = 0;
    const t = e.touches.length === 1 ? e.touches[0] : undefined;
    if (!t) return;
    if (t.clientX < EDGE_PX || t.clientX > window.innerWidth - EDGE_PX) return;
    const target = e.target as Element | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (scrollsSideways(target, el)) return;
    if (String(window.getSelection?.() ?? '').length > 0) return;
    start = { x: t.clientX, y: t.clientY, t: Date.now() };
  };
  const move = (e: TouchEvent) => {
    const t = e.touches.length === 1 ? e.touches[0] : undefined;
    if (!start || !t) return;
    const mx = t.clientX - start.x;
    const my = t.clientY - start.y;
    if (!lock) {
      if (Math.abs(mx) < 12 && Math.abs(my) < 12) return;
      lock = Math.abs(mx) > Math.abs(my) * 1.6 ? 'x' : 'y';
    }
    if (lock !== 'x') return;
    const can = mx < 0 ? !!cbs().onNext : !!cbs().onPrev;
    dx = can ? mx : mx / 6; // nothing that way: a little give, then back
    set(dx * 0.6, false);
  };
  const up = () => {
    if (!start || lock !== 'x') { start = null; return; }
    const fast = Date.now() - start.t < 300 && Math.abs(dx) > 50;
    const far = Math.abs(dx) > el.offsetWidth * 0.25;
    const go = dx < 0 ? cbs().onNext : cbs().onPrev;
    start = null;
    if ((fast || far) && go) {
      haptic(8);
      set(Math.sign(dx) * el.offsetWidth, true);
      timer = window.setTimeout(() => { timer = undefined; set(0, false); go(); }, 160);
    } else set(0, true);
  };
  // A cancelled touch is not a swipe: back to where it was, nothing opens.
  const cancel = () => {
    const moved = !!start && lock === 'x';
    start = null;
    lock = null;
    dx = 0;
    if (moved) set(0, true);
  };
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('touchmove', move, { passive: true });
  el.addEventListener('touchend', up, { passive: true });
  el.addEventListener('touchcancel', cancel, { passive: true });
  return () => {
    el.removeEventListener('touchstart', down);
    el.removeEventListener('touchmove', move);
    el.removeEventListener('touchend', up);
    el.removeEventListener('touchcancel', cancel);
    if (timer !== undefined) window.clearTimeout(timer); // unmounted or turned off mid-slide: don't open the next one
    set(0, false);
  };
}
