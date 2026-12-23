// The planner's budget currency. A budget is a number in the visitor's own money (₹2,000 a person in Delhi, $100 in
// San Francisco), sent with its currency code; Eve's prompts quote it with the right sign. The device picks the
// starting currency (its time zone or language region); the visitor can change it next to the budget.
// Used by the client and the server (both clamp a budget to the same range).

export type CurrencyCode = 'AED' | 'AUD' | 'CAD' | 'EUR' | 'GBP' | 'INR' | 'SGD' | 'USD';

interface CurrencyInfo {
  symbol: string;
  /** Number grouping for this money (₹1,50,000 in India). */
  locale: string;
  min: number;
  max: number;
  step: number;
  /** A comfortable evening out per person, the form's starting budget. */
  start: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  AED: { symbol: 'AED ', locale: 'en-AE', min: 75, max: 7500, step: 25, start: 350 },
  AUD: { symbol: 'A$', locale: 'en-AU', min: 30, max: 3000, step: 10, start: 150 },
  CAD: { symbol: 'C$', locale: 'en-CA', min: 25, max: 2700, step: 10, start: 130 },
  EUR: { symbol: '€', locale: 'en-IE', min: 20, max: 1850, step: 10, start: 90 },
  GBP: { symbol: '£', locale: 'en-GB', min: 15, max: 1600, step: 10, start: 80 },
  INR: { symbol: '₹', locale: 'en-IN', min: 300, max: 170000, step: 100, start: 2000 },
  SGD: { symbol: 'S$', locale: 'en-SG', min: 25, max: 2700, step: 10, start: 130 },
  USD: { symbol: '$', locale: 'en-US', min: 20, max: 2000, step: 10, start: 100 },
};

/** The pick list, A–Z by code. */
export const CURRENCY_CODES = Object.keys(CURRENCIES).sort() as CurrencyCode[];

export function currencyIn(v: unknown): CurrencyCode {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(CURRENCIES, v) ? (v as CurrencyCode) : 'USD';
}

/** A per-person budget inside this currency's range (whole units); `fallback` when it isn't a number. */
export function clampBudget(v: unknown, c: CurrencyCode, fallback = CURRENCIES[c].start): number {
  const n = Number(v);
  const { min, max } = CURRENCIES[c];
  return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n))) : fallback;
}

/** "₹2,000", "$100", "AED 350". */
export function formatMoney(amount: number, c: CurrencyCode): string {
  const info = CURRENCIES[c];
  return `${info.symbol}${Math.round(amount).toLocaleString(info.locale)}`;
}

const EURO_REGIONS = new Set(['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK']);
const REGION_CURRENCY: Record<string, CurrencyCode> = { AE: 'AED', AU: 'AUD', CA: 'CAD', GB: 'GBP', IN: 'INR', SG: 'SGD', US: 'USD' };
const ZONE_CURRENCY: Record<string, CurrencyCode> = {
  'Asia/Kolkata': 'INR',
  'Asia/Calcutta': 'INR',
  'Asia/Dubai': 'AED',
  'Asia/Singapore': 'SGD',
  'Europe/London': 'GBP',
};

/** The device's own money: its time zone first (a phone in India on an en-US language), then its language region. */
export function deviceCurrency(env: { timeZone?: string; languages?: readonly string[] } = {}): CurrencyCode {
  let zone = env.timeZone;
  let langs = env.languages;
  try {
    zone ??= Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {}
  if (!langs && typeof navigator !== 'undefined') langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  if (zone && ZONE_CURRENCY[zone]) return ZONE_CURRENCY[zone]!;
  if (zone?.startsWith('Australia/')) return 'AUD';
  // The Americas: dollars, Canadian ones with a Canadian language setting.
  if (zone?.startsWith('America/')) return (langs || []).some((l) => /[-_]CA\b/i.test(l || '')) ? 'CAD' : 'USD';
  for (const l of langs || []) {
    const region = /[-_]([A-Za-z]{2})\b/.exec(l || '')?.[1]?.toUpperCase();
    if (!region) continue;
    if (REGION_CURRENCY[region]) return REGION_CURRENCY[region]!;
    if (EURO_REGIONS.has(region)) return 'EUR';
  }
  return 'USD';
}
