/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';

export interface LongPressOptions {
  /** How long a finger rests before it counts. Default 450 ms (Android's own long-press is ~400–500 ms). */
  ms?: number;
  /** A finger that moves this far (px) is scrolling, not pressing. Default 10. */
  slop?: number;
}

/**
 * Long-press on touch screens and right-click with a mouse, as one event (a message's menu, a tile's options), at the
 * point it happened. Spread the handlers on the element:
 *   const press = useLongPress((at) => openMenu(at));
 *   <div {...press}>…</div>
 * The browser's own long-press menu and text selection are kept out (give the element `select-none` and
 * `[-webkit-touch-callout:none]` on touch screens), and the click that ends a long-press doesn't reach onClick.
 */
export function useLongPress(onPress: (at: { x: number; y: number }) => void, { ms = 450, slop = 10 }: LongPressOptions = {}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const firedAt = useRef(0);
  // The click that ends a long-press is swallowed however long the finger stayed (iOS sends it after the hold).
  const swallow = useRef(false);
  const cb = useRef(onPress);
  cb.current = onPress;

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  // Events from a menu the press opened, portalled but still inside this element in React's tree, aren't presses on
  // the element: a tap on "Copy" right after the menu opened, or a finger resting on an item.
  const own = (e: { currentTarget: EventTarget; target: EventTarget }) =>
    !(e.currentTarget instanceof Node) || !(e.target instanceof Node) || e.currentTarget.contains(e.target);

  const onPointerDown = useCallback((e: ReactPointerEvent) => {
    if (!own(e)) return;
    swallow.current = false;
    if (e.pointerType === 'mouse') return; // a mouse right-clicks (onContextMenu)
    const at = { x: e.clientX, y: e.clientY };
    start.current = at;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      firedAt.current = Date.now();
      swallow.current = true;
      cb.current(at);
    }, ms);
  }, [ms]);
  const onPointerMove = useCallback((e: ReactPointerEvent) => {
    const s = start.current;
    if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > slop) cancel();
  }, [slop, cancel]);
  const onContextMenu = useCallback((e: ReactMouseEvent) => {
    if (!own(e)) return;
    e.preventDefault();
    // Android also sends a contextmenu for the long-press that already opened it.
    if (Date.now() - firedAt.current < 800) return;
    cancel();
    firedAt.current = Date.now();
    // The ContextMenu key / Shift+F10 can report (0, 0): open by the element instead of the window's corner.
    let at = { x: e.clientX, y: e.clientY };
    if (at.x === 0 && at.y === 0 && e.currentTarget instanceof Element) {
      const r = e.currentTarget.getBoundingClientRect();
      at = { x: r.left + Math.min(24, r.width / 2), y: r.top + Math.min(24, r.height / 2) };
    }
    cb.current(at);
  }, [cancel]);
  const onClickCapture = useCallback((e: ReactMouseEvent) => {
    if (!own(e)) return;
    if (swallow.current || Date.now() - firedAt.current < 800) {
      swallow.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  return { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerCancel: cancel, onPointerLeave: cancel, onContextMenu, onClickCapture };
}
