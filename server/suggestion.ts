// The restaurant page's "what to feature tonight" answer, cleaned before it is cached and sent: the model's JSON
// can miss fields or put the wrong type in one (alternatives as a string, a number for dishName), and the page
// calls .slice/.map/.trim on them. Anything unusable becomes an empty value; no dish name at all → null (a 502).

export interface CleanSuggestion {
  mode: 'from_reviews' | 'from_trending';
  dishName: string;
  dishDescription: string;
  rationale: string;
  alternatives: Array<{ dishName: string; rationale: string }>;
  recommendedRestaurants: Array<{ name: string; city: string; dish: string; why: string }>;
}

// Plain text only (no control characters), trimmed and capped.
function text(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function list<T>(v: unknown, max: number, each: (o: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const item of v) {
    if (out.length >= max) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const t = each(item as Record<string, unknown>);
    if (t) out.push(t);
  }
  return out;
}

export function cleanSuggestion(raw: unknown): CleanSuggestion | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const dishName = text(r.dishName, 80);
  if (!dishName) return null;
  const mode = r.mode === 'from_reviews' ? 'from_reviews' : 'from_trending';
  return {
    mode,
    dishName,
    dishDescription: text(r.dishDescription, 400),
    rationale: text(r.rationale, 600),
    alternatives: list(r.alternatives, 3, (a) => {
      const name = text(a.dishName, 80);
      return name && name.toLowerCase() !== dishName.toLowerCase() ? { dishName: name, rationale: text(a.rationale, 300) } : null;
    }),
    recommendedRestaurants:
      mode === 'from_reviews'
        ? []
        : list(r.recommendedRestaurants, 3, (x) => {
            const name = text(x.name, 120);
            return name ? { name, city: text(x.city, 120), dish: text(x.dish, 80), why: text(x.why, 300) } : null;
          }),
  };
}
