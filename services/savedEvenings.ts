// Recent evenings, kept on this device only (localStorage). Text only: on reopen,
// pictures painted before come back from this device (stopPictures), and only a
// missing first picture is painted again, so reopening costs no new planning call.
import type { DietaryPreference, EveStory, ExperienceStop, StopKind, Vibe } from '@/types';
import { DIETARY_PREFERENCES, STOP_KINDS, VIBES } from '@/constants';
import { clampBudget, currencyIn, type CurrencyCode } from '@/lib/currency';

const DIETARY_IDS = new Set<string>(DIETARY_PREFERENCES.map((d) => d.id));

export type SavedStop = Omit<ExperienceStop, 'status' | 'imageData' | 'imageMime' | 'error'>;

export interface SavedEvening {
  id: string;
  savedAt: number;
  title: string;
  city: string;
  vibe: Vibe;
  party: number;
  dietary: DietaryPreference[];
  budgetPerPerson: number;
  /** The budget's money (older saves: dollars). */
  currency: CurrencyCode;
  whenISO: string;
  startTime: string;
  durationHours: number;
  stops: SavedStop[];
  story?: EveStory | null;
  /** Kept with the star: stays on the list however many new evenings are planned. */
  kept?: boolean;
}

export const RECENT_EVENINGS_KEY = 'eve.recentEvenings.v1';
const KEY = RECENT_EVENINGS_KEY;
/** Evenings not kept with the star: the newest six. */
const MAX = 6;
/** Kept evenings (on top of those six). */
export const MAX_KEPT = 6;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, fallback: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const KINDS = new Set<string>(STOP_KINDS.map((k) => k.kind));
const VIBE_IDS = new Set<string>(VIBES.map((v) => v.id));

/** Defensive copy of stops from storage or a shared link. */
export function sanitizeStops(raw: unknown): SavedStop[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6).flatMap((s: any) => {
    const name = str(s?.name, 120).trim();
    if (!name) return [];
    const kind = (KINDS.has(s?.kind) ? s.kind : 'dinner') as StopKind;
    return [
      {
        kind,
        name,
        oneLineVibe: str(s?.oneLineVibe, 240),
        whyThisFits: str(s?.whyThisFits, 300),
        approxArrival: str(s?.approxArrival, 20),
        durationMinutes: num(s?.durationMinutes, 60, 5, 480),
        walkMinutesFromPrev: num(s?.walkMinutesFromPrev, 0, 0, 240),
        signatureItem: str(s?.signatureItem, 160) || undefined,
        isEveOriginal: !!s?.isEveOriginal,
      },
    ];
  });
}

function sanitizeStory(raw: any): EveStory | null {
  if (!raw || typeof raw !== 'object') return null;
  const keys: (keyof EveStory)[] = ['opening', 'atStop1', 'transition1to2', 'atStop2', 'transition2to3', 'atStop3', 'closing', 'moodArc', 'weatherCue'];
  const out = {} as EveStory;
  for (const k of keys) (out as any)[k] = str(raw[k], 600);
  const later = Array.isArray(raw.laterStops) ? raw.laterStops.map((b: unknown) => str(b, 600)).filter(Boolean).slice(0, 3) : [];
  if (later.length) out.laterStops = later;
  return out.opening || out.atStop1 ? out : null;
}

/**
 * An id for an evening that came without one (a shared ?e= link, a hand-made backup): the same every time it is
 * read, so its backup record, Remove and the open evening all keep pointing at it (a new id on every load did not).
 */
function contentId(title: string, city: string, stops: SavedStop[]): string {
  const s = [title, city, ...stops.map((x) => x.name)].join('|').toLowerCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `e${h.toString(36)}`;
}

export function sanitizeEvening(raw: any): SavedEvening | null {
  if (!raw || typeof raw !== 'object') return null;
  const stops = sanitizeStops(raw.stops);
  if (stops.length === 0) return null;
  return {
    id: str(raw.id, 40) || contentId(str(raw.title, 120), str(raw.city, 120), stops),
    savedAt: num(raw.savedAt, Date.now(), 0, 8.64e15),
    title: str(raw.title, 120) || 'A planned evening.',
    city: str(raw.city, 120),
    vibe: (VIBE_IDS.has(raw.vibe) ? raw.vibe : 'date_night') as Vibe,
    party: num(raw.party, 2, 1, 20),
    // Only Eve's own dietary ids: a shared ?e= link (or an old save) can't put any other text into the prompt.
    dietary: Array.isArray(raw.dietary) ? [...new Set<string>(raw.dietary.filter((d: unknown): d is string => typeof d === 'string' && DIETARY_IDS.has(d)))].slice(0, 8) as DietaryPreference[] : [],
    currency: currencyIn(raw.currency),
    budgetPerPerson: clampBudget(raw.budgetPerPerson, currencyIn(raw.currency)),
    whenISO: /^\d{4}-\d{2}-\d{2}$/.test(raw.whenISO) ? raw.whenISO : '',
    startTime: /^\d{1,2}:\d{2}$/.test(raw.startTime) ? raw.startTime : '19:30',
    durationHours: num(raw.durationHours, 4, 1.5, 8),
    stops,
    story: sanitizeStory(raw.story),
    ...(raw.kept === true ? { kept: true } : {}),
  };
}

export function loadEvenings(): SavedEvening[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.map(sanitizeEvening).filter((e): e is SavedEvening => !!e) : [];
  } catch {
    return [];
  }
}

/** The list as stored: every kept evening (at most MAX_KEPT) and the newest MAX others, in the same order. */
export function trimEvenings(list: SavedEvening[]): SavedEvening[] {
  let kept = 0;
  let others = 0;
  return list.filter((e) => (e.kept ? ++kept <= MAX_KEPT : ++others <= MAX));
}

function write(list: SavedEvening[]): SavedEvening[] {
  const next = trimEvenings(list);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/** Insert or update (same title + city + first stop counts as the same evening). */
export function saveEvening(e: SavedEvening): SavedEvening[] {
  const sig = (x: SavedEvening) => `${x.title}|${x.city}|${x.stops[0]?.name}`.toLowerCase();
  const all = loadEvenings();
  const same = (x: SavedEvening) => x.id === e.id || sig(x) === sig(e);
  // The planner saves without the star: an evening kept before stays kept.
  const kept = e.kept ?? all.some((x) => same(x) && x.kept);
  const next = { ...e, ...(kept ? { kept: true } : {}) };
  if (!kept) delete next.kept;
  return write([next, ...all.filter((x) => !same(x))]);
}

export function removeEvening(id: string): SavedEvening[] {
  return write(loadEvenings().filter((x) => x.id !== id));
}

/**
 * Star / unstar an evening. Null when it can't be kept because MAX_KEPT are kept already (the list is unchanged).
 */
export function toggleKept(id: string): SavedEvening[] | null {
  const all = loadEvenings();
  const e = all.find((x) => x.id === id);
  if (!e) return all;
  if (!e.kept && all.filter((x) => x.kept).length >= MAX_KEPT) return null;
  return write(all.map((x) => (x.id !== id ? x : x.kept ? (({ kept: _k, ...rest }) => rest)(x) : { ...x, kept: true })));
}
