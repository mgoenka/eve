// What Eve heard (the parsed voice / typed wish) applied to the planner form: the fields she picked up replace the
// form's, the rest stay. The plan is then made from the result itself, not from the form's state a render later,
// so a budget or cuisine she heard is in the plan (it used to be set on the form and left out of the plan).
import type { DietaryPreference, Vibe } from '../types';
import { DIETARY_PREFERENCES, VIBES } from '../constants';
import { clampBudget, type CurrencyCode } from './currency';

export interface IntentForm {
  city: string;
  vibe: Vibe;
  party: number;
  dietary: DietaryPreference[];
  budgetPerPerson: number;
  cuisinePref: string;
  freeText: string;
}

export interface HeardIntent {
  location?: string | null;
  vibe?: string | null;
  party?: number | null;
  dietary?: string[] | null;
  budgetPerPerson?: number | null;
  cuisinePref?: string | null;
  freeText?: string | null;
}

const VIBE_IDS = new Set<string>(VIBES.map((v) => v.id));
const DIETARY_IDS = new Set<string>(DIETARY_PREFERENCES.map((d) => d.id));

/**
 * The form with what was heard: party 1–20, budget within the form's range for its currency ($20–2,000 a person,
 * ₹300–1,70,000…), known diets added.
 */
export function applyIntent(form: IntentForm, heard: HeardIntent | null | undefined, currency: CurrencyCode = 'USD'): IntentForm {
  const h = heard || {};
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const location = text(h.location, 120);
  const cuisine = text(h.cuisinePref, 60);
  const wish = text(h.freeText, 500);
  const party = typeof h.party === 'number' && Number.isFinite(h.party) && h.party > 0 ? Math.min(20, Math.max(1, Math.round(h.party))) : form.party;
  const budget =
    typeof h.budgetPerPerson === 'number' && Number.isFinite(h.budgetPerPerson) && h.budgetPerPerson > 0
      ? clampBudget(h.budgetPerPerson, currency)
      : form.budgetPerPerson;
  const heardDiets = Array.isArray(h.dietary) ? h.dietary.filter((d): d is DietaryPreference => typeof d === 'string' && DIETARY_IDS.has(d)) : [];
  return {
    city: location || form.city,
    vibe: typeof h.vibe === 'string' && VIBE_IDS.has(h.vibe) ? (h.vibe as Vibe) : form.vibe,
    party,
    dietary: heardDiets.length ? [...new Set([...form.dietary, ...heardDiets])] : form.dietary,
    budgetPerPerson: budget,
    cuisinePref: cuisine || form.cuisinePref,
    freeText: wish || form.freeText,
  };
}
