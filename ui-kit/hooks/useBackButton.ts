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
/**
 * The address on our entry when the hook takes the entry off itself. The entry under it still has the address it had
 * when ours went on, so an app that changed screens with replaceState on our entry (Scorer: Stats, then the New game
 * tab) would be sent back to that old screen. The pop puts this address back.
 */
let keepHref = '';
let queued = false;
let armedUntil = 0;
/** releaseBackEntry() in flight (1), or done and waiting for the app's next options (2): no new entry meanwhile. */
let releasing: 0 | 1 | 2 = 0;
let releaseTimer: ReturnType<typeof setTimeout> | 0 = 0;
const stuck = new WeakSet<Element>();
let teardown: (() => void) | null = null;

/**
 * Where our entry sits: the entry under it (its URL, and its index where the Navigation API says it). A real Back
 * lands there; a route change made on top of our entry (a hash link inside a tab, location.hash = …) lands
 * somewhere else, also with no mark in history.state, and must not be read as Back (Joy jumped to Chat).
 */
let baseHref = '';
let baseIndex = -1;
const navIndex = (): number => {
  const i = (globalThis as { navigation?: { currentEntry?: { index?: unknown } | null } }).navigation?.currentEntry?.index;
  return typeof i === 'number' && i >= 0 ? i : -1;
};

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
      'color:#fff;font-weight:600;font-size:14px;line-height:1.35;font-family:inherit;text-align:center;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,.4)';
    document.body.appendChild(el);
  }
  el.textContent = text;
  window.clearTimeout(Number(el.dataset.t || 0));
  el.dataset.t = String(window.setTimeout(() => el?.remove(), 3000));
}

/** The "Press Back again" line comes off (and the second press is forgotten) once the screen it was about changes. */
function clearHint() {
  armedUntil = 0;
  if (typeof document === 'undefined') return;
  const el = document.getElementById(HINT_ID);
  if (!el) return;
  window.clearTimeout(Number(el.dataset.t || 0));
  el.remove();
}

/** New options from the app (each render): a different screen drops a pending "Press Back again". */
let seen: BackButtonOptions | null = null;
function setOptions(next: BackButtonOptions) {
  const prev = seen;
  seen = next;
  options = next;
  if (armedUntil && prev && (next.atHome || !next.confirmLeave || next.confirmLeave !== prev.confirmLeave)) clearHint();
  if (releasing === 2) {
    releasing = 0;
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = 0;
  }
}

const needsEntry = () => !!topLayer() || !(options?.atHome ?? true);

function sync() {
  queued = false;
  if (skipNextPop || !options) return;
  const need = needsEntry() && !releasing;
  const have = ourEntry(history.state);
  try {
    if (need && !have) {
      baseHref = location.href;
      baseIndex = navIndex();
      history.pushState({ ...((history.state as object | null) ?? {}), [KEY]: Date.now() }, '');
    }
    else if (!need && have) {
      // Nothing to go back to any more (closed with its own button, or home with a tap): take the entry off.
      keepHref = location.href;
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
  clearHint();
  o.goHome?.();
  return true;
}

let lastHadEntry = false;

function onPop(e: PopStateEvent) {
  const nowOurs = ourEntry(e.state);
  if (skipNextPop) {
    skipNextPop = false;
    const href = keepHref;
    keepHref = '';
    // Taken off by the hook: stay on the address the page had (the browser's hashchange, if any, reads this one).
    if (href && !nowOurs && location.href !== href) {
      try {
        history.replaceState(history.state, '', href);
      } catch {
        /* keep the address the browser landed on */
      }
    }
    lastHadEntry = nowOurs;
    schedule();
    return;
  }
  const was = lastHadEntry;
  lastHadEntry = nowOurs;
  if (was && !nowOurs) {
    // Our entry came off. Back lands on the entry under it; a route change pushed on top of it lands past it (a higher
    // index) or, where the Navigation API is missing, on another URL: the app's own router handles that one.
    const i = navIndex();
    const back = i >= 0 && baseIndex >= 0 ? i <= baseIndex : !baseHref || location.href === baseHref;
    if (back) handleBack();
    else clearHint(); // a route change: the screen the hint was about is gone
  } else if (!was && nowOurs && !needsEntry()) {
    // Landed on an old entry of ours with nothing to close (a route changed under it): step past it.
    keepHref = '';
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
  // Reloaded on our entry (a reload keeps history.state): the entry under it is the one before.
  if (lastHadEntry) {
    const i = navIndex();
    baseIndex = i > 0 ? i - 1 : -1;
    baseHref = '';
  }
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
    // The app changed screens while our entry is on its way off: that is the address to stay on.
    if (keepHref && skipNextPop && ourEntry(history.state)) keepHref = location.href;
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

/**
 * Take the Back entry off now, before the page changes its history itself: a form's own Save / Cancel that then
 * navigates (pushState / replaceState) right after going clean. Without it the entry comes off on the next animation
 * frame, which can land after that navigation and undo it (a frame ~700 ms late in a busy or hidden page). Resolves
 * once the entry is gone (on its popstate; at once when there is none). Until the app's next render no new entry is
 * put on, so the navigation that follows sits where the entry was.
 *
 *   setFormDirty(false); await releaseBackEntry(); navigate('/bills');
 */
export function releaseBackEntry(timeoutMs = 1000): Promise<void> {
  if (typeof window === 'undefined' || typeof history === 'undefined') return Promise.resolve();
  releasing = 1;
  if (releaseTimer) clearTimeout(releaseTimer);
  releaseTimer = 0;
  const finish = () => {
    releasing = 2;
    // No render comes (nothing changed on screen): look again after a while, as usual.
    releaseTimer = setTimeout(() => {
      releaseTimer = 0;
      if (releasing === 2) releasing = 0;
      schedule();
    }, 1000);
  };
  const ours = ourEntry(history.state);
  if (!ours && !skipNextPop) {
    finish();
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let t: ReturnType<typeof setTimeout> | 0 = 0;
    const done = () => {
      window.removeEventListener('popstate', done);
      if (t) clearTimeout(t);
      // No popstate came (history.back() did nothing here): don't swallow the next real Back.
      if (skipNextPop && ourEntry(history.state)) {
        skipNextPop = false;
        keepHref = '';
      }
      finish();
      resolve();
    };
    // Added before the back() so it runs after the hook's own popstate handler (installed earlier).
    window.addEventListener('popstate', done);
    t = setTimeout(done, timeoutMs);
    if (ours && !skipNextPop) {
      keepHref = location.href;
      skipNextPop = true;
      try {
        history.back();
      } catch {
        skipNextPop = false;
        keepHref = '';
        done();
      }
    }
  });
}

/** Tests (no React): install with these options; returns the uninstall function. */
export function __installBackButtonForTests(opts: BackButtonOptions): () => void {
  options = opts;
  seen = opts;
  releasing = 0;
  const off = install();
  return () => {
    off();
    options = null;
    baseHref = '';
    baseIndex = -1;
    skipNextPop = false;
    keepHref = '';
    queued = false;
    armedUntil = 0;
    releasing = 0;
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = 0;
  };
}

/** Tests: change the options of an installed guard (what a re-render does). */
export function __setBackButtonOptionsForTests(opts: BackButtonOptions): void {
  setOptions(opts);
  schedule();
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
        seen = null;
      }
    };
  }, []);
  useEffect(() => {
    setOptions(ref.current);
    schedule();
  });
}
