/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useState, type ReactNode } from 'react';
import { COPYRIGHT, PRIVACY_URL, TERMS_URL } from '../utils/constants';
import { cx } from '../utils/cx';
import { isNativeApp } from '../utils/native';
import { pageBuiltAt } from '../utils/builtAt';

export interface AppFooterProps {
  /** Replaces the "Last Updated …" text (default: when this page was built). Hidden inside the Android app. */
  buildInfo?: ReactNode;
  /** More links after Privacy and Terms, e.g. [{ label: 'Contact', href: 'mailto:…' }]. */
  links?: Array<{ label: string; href: string }>;
  /** Extra content above the links (e.g. a short credit line). */
  children?: ReactNode;
  /**
   * Controls in the bar after the links, e.g. a Sign out button (Reminders). Give buttons `footerLinkClass` to look
   * like the links (same size, colour and 44 px hit area).
   */
  actions?: ReactNode;
  className?: string;
}

/** Links to another origin open in a new tab; same-origin ones (e.g. the footer on mohitgoenka.com itself) don't. */
function external(href: string): boolean {
  try {
    const base = typeof location !== 'undefined' ? location.href : 'https://mohitgoenka.com/';
    const u = new URL(href, base);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin !== new URL(base).origin;
  } catch {
    return false;
  }
}

/**
 * "Last Updated: December 2, 2026 3:04 PM PST": when this page was built (the same line every app's footer shows):
 * the build time the kit's Vite plugin writes into index.html, else the page's Last-Modified.
 */
export function lastUpdatedText(d: Date = pageBuiltAt()): string {
  if (Number.isNaN(d.getTime())) return '';
  return `Last Updated: ${d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`;
}

// Small text like the rest of the bar; an invisible hit area makes each link a 44 px target without changing the look
// (10 px text is ~15 px tall + 2 × 16; "Terms" is ~25 px wide + 2 × 10, so even the shortest link reaches 44 × 44).
/** The footer links' look, for an `actions` button that should match them. */
export const footerLinkClass =
  "relative text-mg-muted transition-colors hover:text-mg-text before:absolute before:-inset-x-2.5 before:-inset-y-4 before:content-['']";
const link = footerLinkClass;

/** This year, read again when the player comes back to the page (round 12: a page left open on Dec 31 kept "© 2026"). */
function useYear(): number {
  const [year, setYear] = useState(() => new Date().getFullYear());
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const check = () => setYear(new Date().getFullYear());
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return year;
}

/**
 * The footer every app and game shows (Mohit 2026-12-02: "the footer should look the same across all the websites"):
 * a thin top border, then "Last Updated …" · "© year Mohit's Creations" · "Privacy Policy · Terms", stacked and
 * centred on phones, three columns from sm up. buildInfo replaces the Last Updated text (hidden inside the Android
 * app, as store builds don't show web build info); children go above the bar (an app's own sign-off line).
 */
export function AppFooter({ buildInfo, links = [], children, actions, className }: AppFooterProps) {
  const all = [{ label: 'Privacy Policy', href: PRIVACY_URL }, { label: 'Terms', href: TERMS_URL }, ...links];
  const info = buildInfo ?? lastUpdatedText();
  const year = useYear();
  return (
    <footer className={cx('relative z-10 mt-auto w-full border-t border-mg-border-subtle px-4 py-3 print:hidden', className)}>
      {children ? <div className="mb-2 flex justify-center text-center">{children}</div> : null}
      <div className="flex flex-col items-center gap-1 text-center text-[10px] text-mg-muted sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-2 sm:text-left">
        <span className="sm:justify-self-start">{info && !isNativeApp() ? info : null}</span>
        <span className="sm:justify-self-center">&copy; {year} {COPYRIGHT}</span>
        <div className="flex items-center gap-2 sm:justify-self-end">
        <nav aria-label="Legal" className="flex items-center gap-2">
          {all.map((l, i) => (
            <span key={l.href} className="flex items-center gap-2">
              {i > 0 ? <span aria-hidden="true">·</span> : null}
              <a href={l.href} {...(external(l.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className={link}>
                {l.label}
              </a>
            </span>
          ))}
        </nav>
        {actions ? (
          <span className="flex items-center gap-2">
            <span aria-hidden="true">·</span>
            {actions}
          </span>
        ) : null}
        </div>
      </div>
    </footer>
  );
}
