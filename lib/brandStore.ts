// The restaurant profile, and the Shops studio's shop profile, on this device (localStorage, backed up by the kit
// under 'eve.restaurantBrand' and 'eve.shopBrand').
import type { RestaurantBrand } from '../types';

export type BrandKind = 'restaurant' | 'shop';
export const BRAND_KEY = 'eve.restaurantBrand';
export const SHOP_BRAND_KEY = 'eve.shopBrand';
export const brandKey = (kind: BrandKind = 'restaurant') => (kind === 'shop' ? SHOP_BRAND_KEY : BRAND_KEY);

// The same caps as the form fields, so a stored profile always fits them.
const CAPS = { name: 120, city: 120, cuisine: 40, voice: 300, signatureDishes: 400 } as const;

/**
 * A stored or synced profile as plain strings (a backup from another device, an old version or a hand-edited
 * value can hold anything: a number or null in a field would crash the page's .trim()). Nothing usable → null.
 */
export function cleanBrand(raw: unknown): RestaurantBrand | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const str = (k: keyof typeof CAPS) => (typeof r[k] === 'string' ? (r[k] as string).slice(0, CAPS[k]) : '');
  const b: RestaurantBrand = { name: str('name'), city: str('city'), cuisine: str('cuisine'), voice: str('voice'), signatureDishes: str('signatureDishes') };
  if (typeof r.primaryColor === 'string' && /^#[0-9a-f]{3,8}$/i.test(r.primaryColor)) b.primaryColor = r.primaryColor;
  return b.name || b.city || b.cuisine || b.voice || b.signatureDishes ? b : null;
}

export function loadBrand(kind: BrandKind = 'restaurant'): RestaurantBrand | null {
  try {
    const raw = globalThis.localStorage?.getItem(brandKey(kind));
    return raw ? cleanBrand(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveBrand(b: RestaurantBrand, kind: BrandKind = 'restaurant') {
  try {
    globalThis.localStorage?.setItem(brandKey(kind), JSON.stringify(b));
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
