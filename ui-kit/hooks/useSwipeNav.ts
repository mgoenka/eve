import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { attachSwipeNav } from '../utils/swipe';

export interface SwipeNavOptions {
  /** A finger moving left (to see what comes next), e.g. the older message. */
  onNext?: () => void;
  /** A finger moving right, e.g. the newer message. */
  onPrev?: () => void;
  enabled?: boolean;
}

/**
 * Swipe a whole page sideways to go to the next or previous item, as a mail app's message view does (Yahoo Mail,
 * Gmail): the page follows the finger, and a swipe of a quarter of the width (or a quick flick) moves on. Touch only;
 * left alone when the finger starts on the screen's edge (the phone's Back), in a box that scrolls sideways (a wide
 * email), in a text box, or while text is selected. Vertical scrolling is untouched. A second finger (a pinch) or a
 * cancelled touch (the browser or the phone took the gesture) puts the page back and never moves on. A swipe is a
 * shortcut only: keep visible next / previous buttons (or keys) for screen readers, keyboards, TV remotes and mice.
 *   const ref = useRef<HTMLElement>(null);
 *   useSwipeNav(ref, { onNext: openOlder, onPrev: openNewer });
 */
export function useSwipeNav(ref: RefObject<HTMLElement | null>, { onNext, onPrev, enabled = true }: SwipeNavOptions) {
  const cbs = useRef({ onNext, onPrev });
  cbs.current = { onNext, onPrev };

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    return attachSwipeNav(el, () => cbs.current);
  }, [ref, enabled]);
}
