/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useMediaQuery } from './useMediaQuery';
import { useSettings } from './useSettings';

/** True when the OS asks for reduced motion OR the user turned it on in SettingsSheet. Gate JS animations/confetti on it. */
export function useReducedMotion(): boolean {
  const system = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [settings] = useSettings();
  return system || settings.reduceMotion;
}

/** Non-hook version for event handlers / animation loops. */
export function prefersReducedMotion(): boolean {
  try {
    if (document.documentElement.dataset.reduceMotion === 'true') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * The behavior for a JS scroll (scrollIntoView / scrollTo): 'smooth' unless reduced motion is on. A JS behavior
 * overrides CSS, so the kit's `scroll-behavior: auto` for "Reduce motion" can't stop `behavior: 'smooth'`.
 *   el.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
 */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}

/**
 * Back to the top of the page (smooth unless reduced motion is on). What the header title does on an app's home
 * screen: the title never leaves the app for the hub (Mohit 2026-12-19); the hub link sits at the top left.
 */
export function scrollToTop(): void {
  try {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  } catch {
    /* very old browsers: no options object */
    try { window.scrollTo(0, 0); } catch { /* SSR */ }
  }
}
