/* generated from app-platform/ui-kit — edit there and re-sync. */
import { readJson, safeSet } from './storage';

export interface MgSettings {
  /** Sound effects on. */
  sound: boolean;
  /** Vibration feedback on (phones that support it). */
  haptics: boolean;
  /** Force reduced motion even if the OS does not ask for it. */
  reduceMotion: boolean;
  /** Run supported features on this device's own AI model when it has one (free, no Sparks). */
  onDeviceAi: boolean;
  /** Bigger text: every rem-sized thing grows 12.5% (<html data-text-size="large">). Apps opt in (SettingsSheet show.largeText). */
  largeText: boolean;
  /** Colour-blind friendly player colours (utils/playerColors.ts; <html data-color-vision="safe">). Apps opt in (show.colorBlind). */
  colorBlind: boolean;
}

export const SETTINGS_KEY = 'mg:settings:v1';
export const DEFAULT_SETTINGS: MgSettings = { sound: true, haptics: true, reduceMotion: false, onDeviceAi: true, largeText: false, colorBlind: false };

type Listener = () => void;
const listeners = new Set<Listener>();
let current: MgSettings = load();

function load(): MgSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  const stored = readJson<Partial<MgSettings>>(SETTINGS_KEY, {});
  const out = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
  // A hand-edited or older value that isn't a boolean falls back to the default (never a string "false" read as on).
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof MgSettings)[]) if (typeof out[k] !== 'boolean') out[k] = DEFAULT_SETTINGS[k];
  return out;
}

function applyToDocument(s: MgSettings): void {
  if (typeof document === 'undefined') return;
  const d = document.documentElement.dataset;
  if (s.reduceMotion) d.reduceMotion = 'true';
  else delete d.reduceMotion;
  if (s.largeText) d.textSize = 'large';
  else delete d.textSize;
  if (s.colorBlind) d.colorVision = 'safe';
  else delete d.colorVision;
}
applyToDocument(current);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== SETTINGS_KEY) return;
    current = load();
    applyToDocument(current);
    listeners.forEach((l) => l());
  });
}

export function getSettings(): MgSettings {
  return current;
}

export function setSettings(patch: Partial<MgSettings>): MgSettings {
  current = { ...current, ...patch };
  safeSet(SETTINGS_KEY, JSON.stringify(current));
  applyToDocument(current);
  listeners.forEach((l) => l());
  return current;
}

export function subscribeSettings(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
