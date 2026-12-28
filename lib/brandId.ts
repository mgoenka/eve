/**
 * Stable brand id for a restaurant or shop: a "name-city" slug, the same on the restaurant page and the server.
 * Names in Latin letters keep the original a-z0-9 slug, so ids already stored (Instagram connections, verified
 * specials) never change. A name in another script (Devanagari "शर्मा ढाबा") keeps its letters: the a-z0-9 slug
 * dropped them, so every such restaurant in one city shared the city's id (or got none), and one restaurant's
 * Instagram connection showed as another's ("taken").
 */
const NON_LATIN_LETTER = /(?![\p{Script=Latin}])\p{L}/u;

export function brandSlug(raw: string): string {
  const lower = raw.normalize('NFC').toLowerCase();
  const slug = NON_LATIN_LETTER.test(lower) ? lower.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-') : lower.replace(/[^a-z0-9]+/g, '-');
  return [...slug.replace(/^-+|-+$/g, '')].slice(0, 80).join('');
}

/** Brand ids the server accepts: what brandSlug makes (1–80 characters). */
export const BRAND_ID_RE = /^[\p{L}\p{M}\p{N}-]{1,80}$/u;

export function brandIdFor(restaurantName: string, city: string, shop = false): string {
  return brandSlug(`${shop ? 'shop-' : ''}${restaurantName || 'eve'}-${city || 'brand'}`);
}
