/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * Stats and streaks per player name, kept on this device (opt-in, docs/kit-features-r5.md): games played, wins, the
 * current and best winning streak, the best score, the last game. A game calls recordGameResult() once a game is
 * over (the same game id twice counts once, so a re-render, a reload or a second results screen can't count it
 * again) and shows playerStats() / playerStatsNote() on its results or setup screen. Names match whatever the case
 * (nameKey), like everywhere else. Nothing leaves the device unless the app adds the key to its backup.
 */
import { fitLength, nameKey } from './names';
import { readJson, safeSet } from './storage';

export interface PlayerStats {
  /** The name as last written (first letter a capital, as the game shows it). */
  name: string;
  games: number;
  wins: number;
  /** Games won in a row up to the last one (0 after a game not won). */
  streak: number;
  bestStreak: number;
  /** Highest numeric score seen (null when the game has no numeric scores). */
  best: number | null;
  /** When the last game ended (ms). */
  lastAt: number;
}

export interface GameResultPlayer {
  name: string;
  score?: number;
  /** Mark who won; without any, everyone level on the top score (above 0) wins, when there are 2 or more players. */
  winner?: boolean;
}

interface Store {
  v: 1;
  players: Record<string, PlayerStats>;
  /** Game ids already counted, newest last (at most RECENT_IDS). */
  ids: string[];
}

/** Names kept per app: the ones not seen for longest go first. */
export const PLAYER_STATS_MAX = 60;
const RECENT_IDS = 30;
const keyOf = (app: string) => `mg:player-stats:${String(app).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'app'}`;
const okKey = (k: string) => !!k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
const nonNeg = (n: unknown) => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : 0);

function load(app: string): Store {
  const raw = readJson<unknown>(keyOf(app), null);
  const out: Store = { v: 1, players: {}, ids: [] };
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as { players?: unknown; ids?: unknown };
  if (Array.isArray(o.ids)) out.ids = o.ids.filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(-RECENT_IDS);
  if (o.players && typeof o.players === 'object') {
    for (const [k, v] of Object.entries(o.players as Record<string, unknown>)) {
      if (!okKey(k) || !v || typeof v !== 'object') continue;
      const p = v as Partial<PlayerStats>;
      const games = nonNeg(p.games);
      const wins = Math.min(games, nonNeg(p.wins));
      const bestStreak = Math.min(wins, nonNeg(p.bestStreak));
      out.players[k] = {
        name: typeof p.name === 'string' && p.name.trim() ? fitLength(p.name, 40) : k,
        games,
        wins,
        streak: Math.min(bestStreak, nonNeg(p.streak)),
        bestStreak,
        best: typeof p.best === 'number' && Number.isFinite(p.best) ? p.best : null,
        lastAt: typeof p.lastAt === 'number' && Number.isFinite(p.lastAt) ? p.lastAt : 0,
      };
    }
  }
  return out;
}

const save = (app: string, s: Store) => safeSet(keyOf(app), JSON.stringify(s));

/**
 * Count one finished game. `gameId` must be the same for every call about the same game (the game's own id, or
 * its start time): a repeat is ignored and returns false. Solo games count games and best score, never a win.
 */
export function recordGameResult(app: string, gameId: string, players: readonly GameResultPlayer[], at = Date.now()): boolean {
  const id = String(gameId ?? '').slice(0, 80);
  if (!id) return false;
  const s = load(app);
  if (s.ids.includes(id)) return false;
  const seen = new Map<string, GameResultPlayer>();
  for (const p of players) {
    const k = nameKey(p?.name);
    if (okKey(k) && !seen.has(k)) seen.set(k, p);
  }
  if (!seen.size) return false;
  const rows = [...seen.entries()];
  const marked = rows.some(([, p]) => p.winner === true);
  const scores = rows.map(([, p]) => (typeof p.score === 'number' && Number.isFinite(p.score) ? p.score : null));
  const top = Math.max(...scores.map((x) => (x === null ? -Infinity : x)));
  const contest = rows.length >= 2;
  rows.forEach(([k, p], i) => {
    const sc = scores[i]!;
    const won = contest && (marked ? p.winner === true : sc !== null && sc > 0 && sc === top);
    const old = s.players[k];
    const streak = won ? (old?.streak ?? 0) + 1 : 0;
    s.players[k] = {
      name: fitLength(String(p.name).trim(), 40) || k,
      games: (old?.games ?? 0) + 1,
      wins: (old?.wins ?? 0) + (won ? 1 : 0),
      streak,
      bestStreak: Math.max(old?.bestStreak ?? 0, streak),
      best: sc === null ? (old?.best ?? null) : Math.max(old?.best ?? -Infinity, sc),
      lastAt: at,
    };
  });
  s.ids = [...s.ids, id].slice(-RECENT_IDS);
  const names = Object.keys(s.players);
  if (names.length > PLAYER_STATS_MAX) {
    names.sort((a, b) => s.players[a]!.lastAt - s.players[b]!.lastAt);
    for (const k of names.slice(0, names.length - PLAYER_STATS_MAX)) delete s.players[k];
  }
  save(app, s);
  return true;
}

/** One player's stats on this device, or null if they never finished a game here. */
export function playerStats(app: string, name: string): PlayerStats | null {
  const k = nameKey(name);
  return okKey(k) ? load(app).players[k] ?? null : null;
}

/** Everyone, most wins first (then most games, then the name). */
export function allPlayerStats(app: string): PlayerStats[] {
  return Object.values(load(app).players).sort((a, b) => b.wins - a.wins || b.games - a.games || a.name.localeCompare(b.name));
}

/** A player renamed by the host keeps their record (merged into the new name's, if it had one). */
export function renamePlayerStats(app: string, from: string, to: string): void {
  const a = nameKey(from), b = nameKey(to);
  if (a === b || !okKey(a) || !okKey(b)) return;
  const s = load(app);
  const old = s.players[a];
  if (!old) return;
  const cur = s.players[b];
  s.players[b] = cur
    ? { name: fitLength(String(to).trim(), 40), games: cur.games + old.games, wins: cur.wins + old.wins, streak: cur.lastAt >= old.lastAt ? cur.streak : old.streak, bestStreak: Math.max(cur.bestStreak, old.bestStreak), best: cur.best === null ? old.best : old.best === null ? cur.best : Math.max(cur.best, old.best), lastAt: Math.max(cur.lastAt, old.lastAt) }
    : { ...old, name: fitLength(String(to).trim(), 40) };
  delete s.players[a];
  save(app, s);
}

/** Forget every stat of this app on this device. */
export function resetPlayerStats(app: string): void {
  save(app, { v: 1, players: {}, ids: [] });
}

/**
 * A short line for a results card note or a setup row: "3 wins in a row", "5 wins in 12 games", "First win!",
 * or undefined when there is nothing worth saying yet (fewer than 2 games, no wins).
 */
export function playerStatsNote(st: PlayerStats | null | undefined): string | undefined {
  if (!st || st.games < 1) return undefined;
  if (st.streak >= 3) return `${st.streak} wins in a row`;
  if (st.wins === 1 && st.streak === 1) return 'First win!';
  if (st.games < 2 || st.wins === 0) return undefined;
  return `${st.wins} ${st.wins === 1 ? 'win' : 'wins'} in ${st.games} games`;
}
