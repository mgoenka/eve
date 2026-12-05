import { useEffect, useRef } from 'react';

/**
 * The phone's Back button (Android, gesture or key) and the browser's: closes the open dialog first, then goes to the
 * home screen, and on the home screen leaves the app. One per app, in its top component:
 *
 *   useBackButton({ atHome: screen === 'home', goHome: () => setScreen('home') });
 *   // mid-game: one stray Back doesn't end the game
 *   useBackButton({ atHome: phase === 'setup', goHome: quitToSetup, confirmLeave: phase === 'playing' && 'Press Back again to leave the game' });
 *   // a step of its own first (a form back to its list): return true when handled
 *   useBackButton({ atHome, goHome, onBack: () => (editing ? (setEditing(null), true) : false) });
 *
 * How: while a dialog is open or a screen other than home shows, the page keeps one history entry of its own on top
 * (same URL). Back takes that entry off, which comes here as popstate; the hook then closes the top dialog (Escape,
 * else its close button), or runs onBack, or goes home, and puts the entry back if it's still needed. On the home
 * screen with nothing open there is no entry, so Back does what it does anyway: leaves the app (Android) or the page.
 *
 * Dialogs are found in the page: [role=dialog], [role=alertdialog], [aria-modal=true], <dialog open>, [role=menu]. Kit
 * Modal and ConfirmDialog close on Escape already; an app's own overlay needs one of those roles and to close on
 * Escape (or have a close / cancel / × button). A dialog that won't close is let go on the next Back (no traps).
 * Apps whose screens are URL routes (#/orders) can leave the screens to the URL history: pass atHome: true. Apps that
 * change the address per screen should do it with replaceState (not pushState), so Back stays one step per screen.
 */
export interface BackButtonOptions {
  /** The home screen shows (Back there leaves the app once no dialog is open). */
  atHome: boolean;
  /** Show the home screen. */
  goHome?: () => void;
  /** A step of the app's own first (a form back to its list, a sub-screen back to its screen): true when handled. */
  onBack?: () => boolean;
  /** Ask before going home from here: the first Back shows this line, a second Back within 3 s goes home. */
  confirmLeave?: string | false | null;
}

const KEY = 'mgBack';
const LAYER = '[role=dialog],[role=alertdialog],[aria-modal=true],dialog[open],[role=menu]';
const CLOSE_LABEL = /\b(close|cancel|dismiss|done|back|not now|no thanks|keep playing|stay)\b/;
const HINT_ID = 'mg-back-hint';

let options: BackButtonOptions | null = null;
let installed = 0;
let skipNextPop = false;
let queued = false;
let armedUntil = 0;
const stuck = new WeakSet<Element>();
let teardown: (() => void) | null = null;

const ourEntry = (state: unknown): boolean => !!state && typeof state === 'object' && !!(state as Record<string, unknown>)[KEY];

function shown(el: Element): boolean {
  if (el.id === HINT_ID || el.closest('[hidden],[inert]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  // Not opacity: a dialog's opening animation starts at 0, and nothing in the page changes after it ends.
  return s.display !== 'none' && s.visibility !== 'hidden';
}

/** The dialog on top (the last one in the page that shows), or null. */
export function topLayer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const all = [...document.querySelectorAll<HTMLElement>(LAYER)].filter((el) => !stuck.has(el) && shown(el));
  // A menu or dialog inside another one is the top one; otherwise the latest in the page (portals append to body).
  return all.length ? all[all.length - 1]! : null;
}

function press(el: HTMLElement) {
  el.click();
}

/** Close a dialog the way a person would: Escape first, then its close / cancel / × button. */
function closeLayer(layer: HTMLElement) {
  const active = document.activeElement;
  const target = active instanceof HTMLElement && layer.contains(active) ? active : layer;
  const esc: KeyboardEventInit = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true } as KeyboardEventInit;
  target.dispatchEvent(new KeyboardEvent('keydown', esc));
  target.dispatchEvent(new KeyboardEvent('keyup', esc));
  window.setTimeout(() => {
    if (!layer.isConnected || !shown(layer)) return;
    for (const b of layer.querySelectorAll<HTMLElement>('button,[role=button],a')) {
      const label = `${b.getAttribute('aria-label') ?? ''} ${b.getAttribute('title') ?? ''} ${b.textContent ?? ''}`.trim().toLowerCase();
      if (/^(×|✕|✖|x)$/.test(label) || CLOSE_LABEL.test(label)) {
        press(b);
        break;
      }
    }
    window.setTimeout(() => {
      // Still open: let it go, so the next Back isn't stuck on it.
      if (layer.isConnected && shown(layer)) stuck.add(layer);
      schedule();
    }, 250);
  }, 120);
}

function hint(text: string) {
  let el = document.getElementById(HINT_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = HINT_ID;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText =
      'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 28px);transform:translateX(-50%);z-index:2147483000;' +
      'max-width:90vw;padding:10px 16px;border-radius:12px;border:1px solid rgba(245,197,66,.5);background:rgba(17,17,17,.94);' +
      'color:#fff;font:600 14px/1.35 inherit;font-family:inherit;text-align:center;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,.4)';
    document.body.appendChild(el);
  }
  el.textContent = text;
  window.clearTimeout(Number(el.dataset.t || 0));
  el.dataset.t = String(window.setTimeout(() => el?.remove(), 3000));
}

const needsEntry = () => !!topLayer() || !(options?.atHome ?? true);

function sync() {
  queued = false;
  if (skipNextPop || !options) return;
  const need = needsEntry();
  const have = ourEntry(history.state);
  try {
    if (need && !have) history.pushState({ ...((history.state as object | null) ?? {}), [KEY]: Date.now() }, '');
    else if (!need && have) {
      // Nothing to go back to any more (closed with its own button, or home with a tap): take the entry off.
      skipNextPop = true;
      history.back();
    }
  } catch {
    /* no history here (sandboxed frame): the app's own buttons still work */
  }
}

function schedule() {
  if (queued) return;
  queued = true;
  (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f: () => void) => setTimeout(f, 16))(sync);
}

/** One Back press: the top dialog, else the app's own step, else home (asking first when confirmLeave says so). */
export function handleBack(): boolean {
  const layer = topLayer();
  if (layer) {
    closeLayer(layer);
    return true;
  }
  const o = options;
  if (!o) return false;
  if (o.onBack?.()) return true;
  if (o.atHome) return false;
  if (o.confirmLeave && Date.now() > armedUntil) {
    armedUntil = Date.now() + 3000;
    hint(o.confirmLeave);
    return true;
  }
  armedUntil = 0;
  document.getElementById(HINT_ID)?.remove();
  o.goHome?.();
  return true;
}

let lastHadEntry = false;

function onPop(e: PopStateEvent) {
  const nowOurs = ourEntry(e.state);
  if (skipNextPop) {
    skipNextPop = false;
    lastHadEntry = nowOurs;
    schedule();
    return;
  }
  const was = lastHadEntry;
  lastHadEntry = nowOurs;
  if (was && !nowOurs) handleBack(); // our entry came off: that was Back
  else if (!was && nowOurs && !needsEntry()) {
    // Landed on an old entry of ours with nothing to close (a route changed under it): step past it.
    skipNextPop = true;
    try {
      history.back();
    } catch {
      skipNextPop = false;
    }
    return;
  }
  schedule();
}

function install() {
  if (typeof window === 'undefined') return () => {};
  lastHadEntry = ourEntry(history.state);
  window.addEventListener('popstate', onPop);
  // Dialogs come and go without telling us: watch the page for them.
  const mo = new MutationObserver(schedule);
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['role', 'aria-modal', 'open', 'hidden', 'style'] });
  // Dialogs that fade or slide in and out: look again once their animation ends.
  document.addEventListener('animationend', schedule, true);
  document.addEventListener('transitionend', schedule, true);
  const track = () => (lastHadEntry = ourEntry(history.state));
  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  // Keep lastHadEntry right when the app (or a router) changes the history itself.
  history.pushState = (...a: Parameters<History['pushState']>) => {
    push(...a);
    track();
  };
  history.replaceState = (...a: Parameters<History['replaceState']>) => {
    // An app tidying its URL (replaceState(null, '', url)) on our entry keeps the entry ours.
    const mark = (history.state as Record<string, unknown> | null)?.[KEY];
    if (mark && !ourEntry(a[0])) a[0] = { ...(a[0] && typeof a[0] === 'object' ? (a[0] as object) : {}), [KEY]: mark };
    replace(...a);
    track();
  };
  return () => {
    window.removeEventListener('popstate', onPop);
    mo.disconnect();
    document.removeEventListener('animationend', schedule, true);
    document.removeEventListener('transitionend', schedule, true);
    history.pushState = push;
    history.replaceState = replace;
  };
}

export function useBackButton(opts: BackButtonOptions): void {
  const ref = useRef(opts);
  ref.current = opts;
  options = opts;
  useEffect(() => {
    if (installed++ === 0) teardown = install();
    return () => {
      if (--installed === 0) {
        teardown?.();
        teardown = null;
        options = null;
      }
    };
  }, []);
  useEffect(() => {
    options = ref.current;
    schedule();
  });
}
