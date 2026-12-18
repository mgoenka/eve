/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useState } from 'react';
import { cx } from '../utils/cx';

export interface PublicCounterProps {
  /** 'game': "2,600 games played · 140 players this week"; 'tool': "1,850 people this week". Default 'game'. */
  kind?: 'game' | 'tool';
  className?: string;
}

interface Totals {
  games: number | null;
  gamesWeek: number | null;
  players: number | null;
  playersWeek: number | null;
}

// The last totals this browser saw (round 10): the line shows at once on a repeat visit instead of popping in after
// the request (it moved the text below it and became the phone's LCP element, +~0.6 s). The request still runs and
// refreshes it. Public, rounded numbers only.
const SAVED_KEY = 'mg-public-counter:v1';
function saved(): Totals | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SAVED_KEY) : null;
    const j = raw ? (JSON.parse(raw) as Partial<Totals> | null) : null;
    if (!j || typeof j !== 'object') return null;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return { games: n(j.games), gamesWeek: n(j.gamesWeek), players: n(j.players), playersWeek: n(j.playersWeek) };
  } catch {
    return null;
  }
}
function save(t: Totals | null): void {
  try {
    if (t) localStorage.setItem(SAVED_KEY, JSON.stringify(t));
  } catch {
    /* storage full or blocked: the line just waits for the request next time */
  }
}

let cache: Promise<Totals | null> | null = null;
function load(): Promise<Totals | null> {
  if (cache) return cache;
  // A timeout like every kit request (a hung request would keep the line from ever showing this page load).
  const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(8000) : undefined;
  cache = fetch('/api/pulse/public', { headers: { accept: 'application/json' }, ...(signal ? { signal } : {}) })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { app?: Totals | null } | null) => {
      const t = j?.app ?? null;
      save(t);
      return t;
    })
    .catch(() => null);
  return cache;
}

/**
 * A quiet line with this app's public totals from the anonymous usage counts (rounded; each number stays hidden
 * until it passes the public threshold, so a new app shows nothing). Shows the last totals this browser saw right away
 * (then the fresh ones); on a first visit it renders nothing until the request answers, and nothing offline.
 */
export function PublicCounter({ kind = 'game', className }: PublicCounterProps) {
  const [t, setT] = useState<Totals | null>(saved);
  useEffect(() => {
    let alive = true;
    // Offline or a failed request keeps the saved line rather than removing it.
    void load().then((v) => alive && v && setT(v));
    return () => {
      alive = false;
    };
  }, []);
  if (!t) return null;
  const fmt = (n: number) => n.toLocaleString();
  // As approved in the mockup: small muted text with the numbers in gold.
  const parts: Array<[number, string]> = [];
  if (kind === 'game' && t.games) parts.push([t.games, 'games played']);
  if (t.playersWeek) parts.push([t.playersWeek, `${kind === 'game' ? 'players' : 'people'} this week`]);
  if (!parts.length) return null;
  return (
    <p className={cx('text-xs text-mg-muted', className)}>
      {parts.map(([n, label], i) => (
        <span key={label}>
          {i > 0 ? <span aria-hidden="true"> · </span> : null}
          <span className="font-semibold tabular-nums text-mg-gold">{fmt(n)}</span> {label}
        </span>
      ))}
    </p>
  );
}

export default PublicCounter;
