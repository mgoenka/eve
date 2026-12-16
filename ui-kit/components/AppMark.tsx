/* generated from app-platform/ui-kit — edit there and re-sync. */
import { cx } from '../utils/cx';

export interface AppMarkProps {
  /** The app icon. Default '/favicon.svg' (the shared app icon every app ships). */
  src?: string;
  className?: string;
}

/**
 * The app's own icon above the "Mohit's / Name!" title on the first screen (Mohit 2026-12-16):
 * 88 px with a soft gold glow and a short fade-in; 48 px on landscape phones so the buttons stay on screen.
 * Decorative: the title right under it names the app.
 */
export function AppMark({ src = '/favicon.svg', className }: AppMarkProps) {
  // Class names are written out in full so Tailwind finds them ([@media(max-height:500px)] = landscape phones).
  return (
    <div aria-hidden="true" className={cx('relative mx-auto mb-3 flex w-fit justify-center [@media(max-height:500px)]:mb-1', className)}>
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 size-[260px] -translate-x-1/2 -translate-y-1/2 rounded-full [@media(max-height:500px)]:size-[140px]"
        style={{ background: 'radial-gradient(circle, rgba(245,197,66,0.20) 0%, rgba(245,197,66,0.07) 38%, transparent 68%)' }}
      />
      <img
        src={src}
        alt=""
        width={88}
        height={88}
        decoding="async"
        draggable={false}
        className="relative size-[88px] select-none rounded-[22px] animate-fade-in shadow-[0_0_0_1px_rgba(245,197,66,0.28),0_12px_36px_rgba(0,0,0,0.55),0_0_28px_rgba(245,197,66,0.16)] in-[.mg-tv]:size-28 [@media(max-height:500px)]:size-12 [@media(max-height:500px)]:rounded-xl"
      />
    </div>
  );
}
