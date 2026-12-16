/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../utils/cx';
import { isBackKey } from '../utils/keyShortcut';
import { useIsPhone } from '../hooks/useMediaQuery';

export interface ActionMenuItem {
  key: string;
  label: string;
  icon?: ReactNode;
  /** Rose text (Delete, Leave). */
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface ActionMenuProps {
  open: boolean;
  /** Where it opens: the pressed point (long-press, right-click) or the button's box. */
  anchor: { x: number; y: number } | DOMRect | null;
  /** The menu's accessible name ("Message options"). */
  label: string;
  /** Above the items: a row of quick choices, like a chat's reactions. Its buttons should have role="menuitem". */
  header?: ReactNode;
  items: ActionMenuItem[];
  onClose: () => void;
  /** The button that opens it (a ⋯ button): pressing it again closes the menu instead of reopening it. Optional: a
   *  focused button with aria-haspopup when the menu opened counts as the trigger too. */
  triggerRef?: RefObject<HTMLElement | null>;
}

const WIDTH = 248;
const GAP = 8;

/**
 * A message's or tile's menu (one menu for every item, instead of buttons repeated on each): opened by a hover
 * button, a right-click or a long-press (hooks/useLongPress). On a phone it is a bottom sheet, as Android and iOS show
 * them; on a wider screen it opens beside the press, kept inside the window. Escape, a tap outside, scrolling or the
 * Back button (role="menu", hooks/useBackButton) closes it; arrow keys move between items; picking one closes it first.
 */
export function ActionMenu({ open, anchor, label, header, items, onClose, triggerRef }: ActionMenuProps) {
  const phone = useIsPhone();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // Placed once its height is known: below-right of the press, flipped up or left where it would leave the window;
  // placed again when its content grows or shrinks (a "+ More reactions" row), and never taller than the window
  // (it scrolls inside: a 740x360 landscape phone).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || phone || !anchor || !el) { setPos(null); return; }
    const place = () => {
      const h = el.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const box = 'width' in anchor ? anchor : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
      let left = box.left;
      if (left + WIDTH > vw - GAP) left = Math.max(GAP, box.right - WIDTH);
      let top = box.bottom + 4;
      if (top + h > vh - GAP) top = box.top - h - 4;
      top = Math.max(GAP, Math.min(top, vh - GAP - h));
      setPos((p) => {
        const next = { left: Math.min(Math.max(GAP, left), vw - WIDTH - GAP), top };
        return p && p.left === next.left && p.top === next.top ? p : next;
      });
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, phone, anchor]);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const trigger = triggerRef?.current ?? (before?.closest?.('[aria-haspopup]') as HTMLElement | null) ?? null;
    const first = ref.current?.querySelector<HTMLElement>('[role=menuitem]:not([disabled])');
    first?.focus({ preventScroll: true });
    // A press on the trigger closes the menu and its click is swallowed (it would open the menu again).
    const swallowClick = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current || ref.current.contains(t)) return;
      // Phone sheet: the backdrop closes it on its own click, so the tap doesn't fall through to what's under it.
      if ((t as Element).closest?.('[data-mg-menu-backdrop]')) return;
      if (trigger?.contains(t)) {
        document.addEventListener('click', swallowClick, { capture: true, once: true });
        window.setTimeout(() => document.removeEventListener('click', swallowClick, true), 600);
      }
      close.current();
    };
    // Scrolling the page closes the popover; scrolling inside the menu (a long reactions row) doesn't.
    const scrolled = (e: Event) => { if (!(e.target instanceof Node && ref.current?.contains(e.target))) close.current(); };
    // An on-screen keyboard closing (the composer lost focus to the menu) resizes a phone's window: only a width change
    // (rotation, a window resize) closes it.
    let width = window.innerWidth;
    const resized = () => { if (!phone || window.innerWidth !== width) close.current(); width = window.innerWidth; };
    // Escape or a TV remote's Back closes the menu only: on window, in the capture phase, so it runs before a kit Modal
    // the menu was opened from (that one listens on document) and stops there.
    const esc = (e: KeyboardEvent) => {
      const back = isBackKey(e);
      if (e.key !== 'Escape' && !back) return;
      e.stopPropagation();
      if (back) e.preventDefault();
      close.current();
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', esc, true);
    window.addEventListener('resize', resized);
    if (!phone) window.addEventListener('scroll', scrolled, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', esc, true);
      window.removeEventListener('resize', resized);
      window.removeEventListener('scroll', scrolled, true);
      if (before && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, [open, phone, triggerRef]);

  if (!open || typeof document === 'undefined') return null;

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); all[(n + all.length) % all.length]?.focus(); };
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(all.length - 1);
    else if (e.key === 'Tab') close.current();
  };

  const list = (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx(
        'bg-mg-elevated border border-mg-border shadow-mg-card text-mg-text',
        phone
          ? 'w-full rounded-t-mg-xl px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] animate-mg-sheet-up'
          : 'fixed z-[310] rounded-mg-lg p-1.5 animate-mg-pop overflow-y-auto overscroll-contain',
      )}
      style={phone ? undefined : { width: WIDTH, maxHeight: `calc(100vh - ${2 * GAP}px)`, left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      {phone && <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-mg-border-strong" aria-hidden="true" />}
      {header && <div className={cx('pb-1.5 mb-1.5 border-b border-mg-border-subtle', phone && 'px-1')}>{header}</div>}
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          role="menuitem"
          disabled={it.disabled}
          onClick={() => { close.current(); it.onSelect(); }}
          className={cx(
            'flex w-full items-center gap-3 rounded-mg px-3 text-left text-[15px] transition-colors disabled:opacity-40',
            phone ? 'min-h-12' : 'min-h-10 pointer-coarse:min-h-12 sm:text-sm',
            'focus-visible:outline-none focus-visible:bg-mg-surface-2 hover:bg-mg-surface-2',
            it.danger ? 'text-mg-danger' : 'text-mg-text',
          )}
        >
          {it.icon && <span className="w-5 shrink-0 flex justify-center" aria-hidden="true">{it.icon}</span>}
          {it.label}
        </button>
      ))}
    </div>
  );

  return createPortal(
    phone ? (
      <div className="fixed inset-0 z-[310] flex items-end" role="dialog" aria-modal="true" aria-label={label}>
        <div className="absolute inset-0 bg-black/50 animate-mg-backdrop" aria-hidden="true" data-mg-menu-backdrop="" onClick={() => close.current()} />
        <div className="relative w-full max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain">{list}</div>
      </div>
    ) : list,
    document.body,
  );
}
