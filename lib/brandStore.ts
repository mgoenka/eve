// The restaurant profile on this device (localStorage, backed up by the kit under 'eve.restaurantBrand').
import type { RestaurantBrand } from '../types';

export const BRAND_KEY = 'eve.restaurantBrand';

export function loadBrand(): RestaurantBrand | null {
  try {
    const raw = globalThis.localStorage?.getItem(BRAND_KEY);
    const b = raw ? (JSON.parse(raw) as RestaurantBrand) : null;
    return b && typeof b === 'object' ? b : null;
  } catch {
    return null;
  }
}

export function saveBrand(b: RestaurantBrand) {
  try {
    globalThis.localStorage?.setItem(BRAND_KEY, JSON.stringify(b));
  } catch {}
}

const FIELDS = ['name', 'city', 'cuisine', 'voice', 'signatureDishes'] as const;
const same = (a: Partial<RestaurantBrand>, b: Partial<RestaurantBrand>) => FIELDS.every((f) => (a[f] || '') === (b[f] || ''));

/**
 * Whether the fields on screen are worth writing. Never the demo restaurant the page starts with when nothing is
 * stored (on a fresh device it would get a new backup timestamp and could replace the real profile synced from
 * another device), and never what is already stored (a sync that just filled the fields isn't written back).
 */
export function shouldSaveBrand(next: RestaurantBrand, stored: RestaurantBrand | null, seed: Partial<RestaurantBrand>): boolean {
  if (stored) return !same(next, stored);
  return !same(next, seed);
}
