/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * "Won 2 of 3 in this room": games won by each player while the room stays open (Play again and New game keep the
 * room and its players). The host keeps the tally (and its saved screen, so a reload keeps it), keyed by nameKey;
 * phones get { games, wins } with the game-over state and show the same line on their results card.
 *
 * The kit copy of the games' lib/roomWins.ts (Bingo, Covert, Faceoff, Trivio; Ascend's utils/roomWins.ts): same
 * shape and the same saved data, so a game can switch to it without losing a tally.
 */
import { nameKey } from './names';

export interface RoomWins {
  /** The room (nameKey) the games were played in: another room starts the count again. '' for an older save. */
  room: string;
  /** Finished games in this room. */
  games: number;
  /** Games won (ties: everyone level on top), by nameKey. */
  wins: Record<string, number>;
}

export const NO_ROOM_WINS: RoomWins = Object.freeze({ room: '', games: 0, wins: Object.freeze({}) as Record<string, number> });

/** A name that can't be a key ("__proto__", "constructor"…): never counted. */
const okKey = (k: string) => !!k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
const winsOf = (wins: Record<string, number>, k: string) => (Object.prototype.hasOwnProperty.call(wins, k) ? wins[k]! : 0);
/** The tally for `room`: the same one, or a fresh one when the room changed. */
const forRoom = (t: RoomWins, room: string): RoomWins => (nameKey(room) === t.room ? t : { room: nameKey(room), games: 0, wins: {} });

/**
 * One more finished game in `room`, scored: everyone level on the top score wins it (nobody does when the top is 0
 * or less). A solo game is no contest and isn't counted.
 */
export function addRoomGame(t: RoomWins, room: string, scores: readonly { name: string; score: number }[]): RoomWins {
  const base = forRoom(t, room);
  if (scores.length < 2) return base;
  const nums = scores.map((s) => (Number.isFinite(s.score) ? s.score : 0));
  const top = Math.max(...nums);
  const wins = { ...base.wins };
  if (top > 0) {
    const counted = new Set<string>();
    scores.forEach((s, i) => {
      const k = nameKey(s.name);
      if (nums[i] === top && okKey(k) && !counted.has(k)) { counted.add(k); wins[k] = winsOf(wins, k) + 1; }
    });
  }
  return { room: base.room, games: base.games + 1, wins };
}

/** One more finished game in `room`, won by `winners` (none: a game nobody won still counts as played). */
export function addRoomWinners(t: RoomWins, room: string, winners: readonly string[]): RoomWins {
  const base = forRoom(t, room);
  const wins = { ...base.wins };
  for (const k of new Set(winners.map(nameKey))) if (okKey(k)) wins[k] = winsOf(wins, k) + 1;
  return { room: base.room, games: base.games + 1, wins };
}

/** The host renamed the room: the count goes with it. */
export const roomRenamedWins = (t: RoomWins, newRoom: string): RoomWins => ({ ...t, room: nameKey(newRoom) });

/** The host renamed a player: their wins go with them (merged into the new name's, if it had some). */
export function renameRoomWins(t: RoomWins, from: string, to: string): RoomWins {
  const a = nameKey(from), b = nameKey(to);
  if (a === b || !okKey(b) || !Object.prototype.hasOwnProperty.call(t.wins, a)) return t;
  const wins = { ...t.wins };
  wins[b] = Math.min(t.games, winsOf(wins, b) + wins[a]!);
  delete wins[a];
  return { ...t, wins };
}

/** How many games `name` won in this room. */
export const roomWinsOf = (t: Pick<RoomWins, 'wins'> | null | undefined, name: string): number => (t ? winsOf(t.wins, nameKey(name)) : 0);

/** The results card's note under a name, from the room's second game on: "Won 2 of 3 in this room". */
export function roomWinsNote(t: Pick<RoomWins, 'games' | 'wins'> | null | undefined, name: string): string | undefined {
  if (!t) return undefined;
  const w = winsOf(t.wins, nameKey(name));
  return t.games >= 2 && w > 0 ? `Won ${w} of ${t.games} in this room` : undefined;
}

/** What phones need on their results card (no room name): { games, wins }. */
export const roomWinsForPhones = (t: RoomWins): Pick<RoomWins, 'games' | 'wins'> => ({ games: t.games, wins: { ...t.wins } });

/** A saved (or received) tally read back safely: bad numbers, unsafe keys and counts above `games` are dropped. */
export function readRoomWins(v: unknown): RoomWins {
  if (!v || typeof v !== 'object') return { room: '', games: 0, wins: {} };
  const o = v as { room?: unknown; games?: unknown; wins?: unknown };
  const games = Number.isInteger(o.games) && (o.games as number) >= 0 ? (o.games as number) : 0;
  const wins: Record<string, number> = {};
  if (o.wins && typeof o.wins === 'object') {
    for (const [k, n] of Object.entries(o.wins as Record<string, unknown>)) if (okKey(k) && Number.isInteger(n) && (n as number) > 0 && (n as number) <= games) wins[k] = n as number;
  }
  return { room: typeof o.room === 'string' ? o.room : '', games, wins };
}
