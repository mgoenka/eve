/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * India mode: one home-page switch per game, World 🌍 / India 🇮🇳 (Mohit, 2026-12-21: "Just on the home page, have
 * the option to change it to India mode, but it should have Indian theme. For example, if I play Faceoff, it should
 * be like Indian Family Feud"; "Don't say Indian everywhere"; "Keep the Mojo nomenclature").
 *
 * So India mode changes the CONTENT (surveys, clues, words, phrases, products) to feel at home for a family in India,
 * while the game's words stay the same: no "Indian" labels in the game, and every amount stays Mojo (Ɱ).
 * The host's device decides: content made there (AI or built in) follows its pick, and room phones just show it.
 * Every device starts on World (Mohit 2026-12-22: "Keep the default as World ... make it sticky, so whatever people
 * choose stays"); a tap on the switch is saved for that game on that device and stays until it is tapped again.
 * Pure TypeScript with no imports and no DOM at import time: servers import it too (../ui-kit/utils/region.ts).
 */

export type Region = 'world' | 'india';

/** The switch's two options, in this order everywhere (the same names Ascend's India / World ladders use). */
export const REGION_OPTIONS: ReadonlyArray<{ id: Region; label: string }> = [
  { id: 'world', label: 'World 🌍' },
  { id: 'india', label: 'India 🇮🇳' },
];

/** Anything else (old clients, junk) is World. */
export const cleanRegion = (v: unknown): Region => (v === 'india' ? 'india' : 'world');

export const isIndia = (v: unknown): boolean => cleanRegion(v) === 'india';

/** World, everywhere (India time no longer starts on India: Mohit 2026-12-22). */
export function defaultRegion(): Region {
  return 'world';
}

export const regionKey = (app: string) => `${app}:region:v1`;

/** This device's saved pick for the game, else World. */
export function loadRegion(app: string): Region {
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(regionKey(app)); } catch { /* server, private mode */ }
  return saved === 'india' || saved === 'world' ? saved : defaultRegion();
}

export function saveRegion(app: string, region: Region): void {
  try { window.localStorage.setItem(regionKey(app), cleanRegion(region)); } catch { /* private mode */ }
}

/**
 * The line every AI prompt adds in India mode (empty for World, so World prompts are unchanged). `what` names the
 * game's content ("survey questions and answers", "clues", ...).
 */
export function regionPromptLine(region: unknown, what = 'content'): string {
  if (!isIndia(region)) return '';
  return `Players: a family in India. Make the ${what} feel at home for Indian players: everyday Indian life, homes, food, festivals, weddings, school and office life, places, Bollywood and regional films, TV, cricket, Indian brands and names, alongside things people in India widely know. Write in English; common Indian words (chai, Diwali, auto-rickshaw) are fine. Do not keep saying "India" or "Indian" in the text: the content itself should be Indian. Never name or ask about gods, goddesses or deities.`;
}

// The pick in force on this page: the home-page switch sets it (useRegion), and each game's AI/content code reads it
// when it builds a request, so the region doesn't have to be threaded through every call.
let active: Region = 'world';
export const activeRegion = (): Region => active;
export function setActiveRegion(r: unknown): void { active = cleanRegion(r); }

/** Keeps a theme picked from a list apart from India mode in cache keys and dailies: "Food" vs "Food|india". */
export const regionTag = (region: unknown): string => (isIndia(region) ? 'india' : '');
