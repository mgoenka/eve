/* generated from app-platform/ui-kit — edit there and re-sync. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../utils/cx';
import { bindToastHandlers, dismissToast, fitToasts, showToast } from '../utils/toastBus';
import type { ToastItem, ToastOptions, ToastTone } from '../utils/toastBus';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from './icons';
import { withMojoMark } from './Mojo';

export type { ToastOptions, ToastTone };

export interface ToastApi {
  /** Show a toast; returns its id. */
  toast: (opts: ToastOptions | string) => string;
  success: (message: ReactNode, opts?: Omit<ToastOptions, 'message' | 'tone'>) => string;
  error: (message: ReactNode, opts?: Omit<ToastOptions, 'message' | 'tone'>) => string;
  info: (message: ReactNode, opts?: Omit<ToastOptions, 'message' | 'tone'>) => string;
  warning: (message: ReactNode, opts?: Omit<ToastOptions, 'message' | 'tone'>) => string;
  dismiss: (id: string) => void;
}

const api: ToastApi = {
  toast: showToast,
  success: (message, o) => showToast({ ...o, message, tone: 'success' }),
  error: (message, o) => showToast({ ...o, message, tone: 'error' }),
  info: (message, o) => showToast({ ...o, message, tone: 'info' }),
  warning: (message, o) => showToast({ ...o, message, tone: 'warning' }),
  dismiss: dismissToast,
};

const ToastContext = createContext<ToastApi>(api);

/** `const { success, error } = useToast();` Works anywhere under <ToastProvider>. */
export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const toneStyles: Record<ToastTone, { box: string; icon: ReactNode }> = {
  info: { box: 'border-mg-gold/40', icon: <InfoIcon size={18} className="text-mg-gold" /> },
  success: { box: 'border-mg-success/40', icon: <CheckIcon size={18} className="text-mg-success" /> },
  warning: { box: 'border-mg-warning/40', icon: <AlertIcon size={18} className="text-mg-warning" /> },
  error: { box: 'border-mg-danger/50', icon: <AlertIcon size={18} className="text-mg-danger" /> },
};

export interface ToastProviderProps {
  children: ReactNode;
  /** Default 'bottom'. */
  position?: 'bottom' | 'top';
  /** Max toasts visible at once. Default 3. */
  max?: number;
}

/** Mount once near the root. Also receives toasts sent with showToast() from non-React code (SW updates, shareOrCopy). */
export function ToastProvider({ children, position = 'bottom', max = 3 }: ToastProviderProps) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setItems((list) => list.filter((x) => x.id !== id));
  }, []);

  const show = useCallback(
    (item: ToastItem) => {
      setItems((list) => fitToasts(list, item, max));
      const prev = timers.current.get(item.id);
      if (prev) clearTimeout(prev);
      timers.current.delete(item.id);
      if (item.duration > 0) timers.current.set(item.id, setTimeout(() => dismiss(item.id), item.duration));
    },
    [dismiss, max],
  );
  // A mouse on a toast's buttons, or focus in it (its Undo / Reload button), holds it: an Undo that vanishes while you
  // reach for it, or while a screen reader reads it, is no Undo. Leaving starts its time again (at least 2 s). A finger
  // never holds it (round 12: a touch that ended on a toast kept it over the game's Next button).
  const hold = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
  }, []);
  const release = useCallback(
    (item: ToastItem) => {
      if (item.duration <= 0 || timers.current.has(item.id)) return;
      timers.current.set(item.id, setTimeout(() => dismiss(item.id), Math.max(2000, Math.min(item.duration, 4000))));
    },
    [dismiss],
  );

  useEffect(() => bindToastHandlers(show, dismiss), [show, dismiss]);
  useEffect(() => {
    const map = timers.current;
    return () => map.forEach((t) => clearTimeout(t));
  }, []);

  const value = useMemo<ToastApi>(() => ({ ...api, dismiss }), [dismiss]);

  const region =
    typeof document !== 'undefined'
      ? createPortal(
          <div
            aria-live="polite"
            aria-relevant="additions"
            className={cx(
              'pointer-events-none fixed inset-x-0 z-[400] flex flex-col items-center gap-2 px-3',
              position === 'bottom' ? 'bottom-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))]' : 'top-[max(0.75rem,calc(env(safe-area-inset-top)+0.5rem))]',
            )}
          >
            {items.map((t) => (
              <div
                key={t.id}
                role={t.tone === 'error' ? 'alert' : 'status'}
                onPointerEnter={(e) => { if (e.pointerType !== 'touch') hold(t.id); }}
                onPointerLeave={(e) => { if (e.pointerType !== 'touch' && !e.currentTarget.contains(document.activeElement)) release(t); }}
                onFocus={() => hold(t.id)}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) release(t); }}
                // Taps pass through the toast's text to the game under it (round 12: "Updating the game server,
                // reconnecting…" sat over Derby's Next button); only its own buttons take them.
                className={cx(
                  'pointer-events-none flex w-full max-w-md items-start gap-3 rounded-mg border bg-mg-elevated/95 px-4 py-3 text-sm text-mg-text shadow-mg-card backdrop-blur-md animate-mg-pop',
                  toneStyles[t.tone].box,
                )}
              >
                <span className="mt-0.5 shrink-0">{toneStyles[t.tone].icon}</span>
                <div className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
                  {t.title ? <p className="font-semibold text-mg-text">{t.title}</p> : null}
                  <div className={t.title ? 'text-mg-text-2' : ''}>{withMojoMark(t.message)}</div>
                </div>
                {t.action ? (
                  <button
                    type="button"
                    onClick={() => {
                      t.action?.onClick();
                      dismiss(t.id);
                    }}
                    // The button itself is the 44 px tap area (round 12; it was a 36 px pill with a ::before that
                    // tap-target probes don't see); the gold pill inside looks and sits exactly as before, focus ring included.
                    className="pointer-events-auto group -my-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-mg-sm text-sm font-semibold text-mg-on-gold focus-visible:outline-none"
                  >
                    <span className="inline-flex min-h-9 items-center rounded-mg-sm bg-mg-gold px-3 group-hover:bg-mg-gold-hover group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-mg-gold group-focus-visible:[outline-style:solid]">
                      {t.action.label}
                    </span>
                  </button>
                ) : null}
                {/* 44 px button (round 12; it was 36 px with a ::before); the 36 px hover square inside sits as before. */}
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={() => dismiss(t.id)}
                  className="pointer-events-auto group -my-2 -ml-1 -mr-3 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-mg-sm text-mg-muted hover:text-mg-text focus-visible:outline-none"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-mg-sm group-hover:bg-white/5 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-mg-gold group-focus-visible:[outline-style:solid]">
                    <CloseIcon size={16} />
                  </span>
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )
      : null;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {region}
    </ToastContext.Provider>
  );
}
