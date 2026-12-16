/* generated from app-platform/server-kit/credits — edit there and re-sync. */
// Every business number of the AI credits system lives in this file.

/** 1 credit = this many US dollars of Mohit's real AI cost (Gemini API, Paid tier, Standard). */
export const CREDIT_USD = 0.001;

/**
 * Google Play's fee on the packs: US first $1M a year = 10% service fee + 5% Play Billing fee (new fee model since
 * 2026-06-30; the account group is set up in Play Console > Associated developer accounts, checked 2026-11-26).
 * Worst-case checks (tests) still use 0.30.
 */
export const GOOGLE_FEE = 0.15;

/**
 * Pricing target the round packs were chosen against: revenue after fees ÷ the AI cost the Sparks can buy.
 * Packs are fixed round numbers (same on Play and the web) rather than derived from this; the test
 * checks every pack still earns at least MIN_MARGIN in the worst case (Play 30 %, Stripe worst case).
 */
export const MARGIN = 2;
/** Floor every pack must clear in the worst case (Play 30 % fee). */
export const MIN_MARGIN = 1.3;

/**
 * Free Sparks once per wallet (Android: package + app user id; web: browser), granted on the wallet's first
 * metered action or explicit claim (purchase, promo code, checkout), never on a plain balance read. Limited
 * per client address (STARTER_PER_IP) and by a global daily budget (STARTER_DAILY_CAP).
 */
export const STARTER_CREDITS = 100;

/**
 * Starter grants per client address (IPv4 address, IPv6 /64) per rolling STARTER_WINDOW_MS, counted separately
 * for Android wallets and web wallets. 5 a day lets a party on one Wi-Fi or a carrier NAT start with free
 * Sparks; clearing app data / cookies in a loop does not mint free AI. Later wallets from the address start at 0.
 */
export const STARTER_PER_IP = 5;
/**
 * Android wallets per address: phone carriers put many people behind one IPv4 address (CGNAT), and Android
 * users installed the app from Play, so they get a looser per-address limit (the global daily cap still applies).
 */
export const STARTER_PER_IP_ANDROID = 30;
export const STARTER_WINDOW_MS = 24 * 60 * 60_000;

/**
 * Global backstop across every app: at most this many starter grants per UTC day (env STARTER_DAILY_CAP
 * overrides; 0 pauses starter grants). Kept in a sharded counter (STARTER_BUDGET_SHARDS docs per day, each
 * allowed ceil(cap / shards)) so no single Firestore doc gets hot. Exhausted: new wallets start at 0 and the
 * balance answer says starterPaused (the sheet explains it).
 */
export const STARTER_DAILY_CAP = 3000;
export const STARTER_BUDGET_SHARDS = 10;
export function starterDailyCap(env: string | undefined = process.env.STARTER_DAILY_CAP): number {
  const n = env === undefined || env.trim() === '' ? NaN : Number(env);
  return Number.isInteger(n) && n >= 0 ? n : STARTER_DAILY_CAP;
}

/** Play voided purchases (refunds, chargebacks) are fetched at most this often per package. */
export const PLAY_VOIDED_SYNC_MS = 6 * 60 * 60_000;

/** Payment providers that sell credit packs: Play in the Android apps, Stripe Checkout on the websites. */
export const PAYMENT_PROVIDERS = ['play', 'stripe'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

/**
 * What Stripe keeps from a web sale, priced for the worst common case so the 2x margin always holds:
 * card processing 2.9% + $0.30, Managed Payments (Stripe as merchant of record: sales tax/VAT, fraud,
 * disputes) 3.5%, and a 1.5% cushion for international cards. Tax itself is added on top of the price
 * at checkout (tax_behavior "exclusive"), so the buyer pays it, not Mohit.
 */
export const STRIPE_FEE = { rate: 0.029 + 0.035 + 0.015, fixedUsd: 0.3 } as const;

/** Smallest pack sold on the web: Stripe's fixed $0.30 would eat a third of a $0.99 pack. */
export const WEB_MIN_PACK_USD = 4.99;

/**
 * Sparks packs: one table for every provider, round numbers, more Sparks per dollar as packs grow
 * (303 / 334 / 401 / 450 / 500 per $). On Play these are one-time consumable products with the same ids in every app;
 * on the web they are Stripe prices (lookup key stripeLookupKey(id)). priceUsd = US list price.
 * Worst-case margin (revenue after fees ÷ AI cost): Play 30 % 2.3x / 1.75x / 1.4x; Stripe – / 2.15x / 1.8x.
 */
export const PACKS = [
  { id: 'ai_credits_099', priceUsd: 0.99, credits: 300 },
  { id: 'ai_credits_299', priceUsd: 2.99, credits: 1000 },
  { id: 'ai_credits_499', priceUsd: 4.99, credits: 2000 },
  { id: 'ai_credits_999', priceUsd: 9.99, credits: 4500 },
  { id: 'ai_credits_1999', priceUsd: 19.99, credits: 10000 },
] as const;

export type PackId = (typeof PACKS)[number]['id'] | typeof CUSTOM_PACK_ID | typeof TIP_PACK_ID;

/**
 * Website only: buyers pick their own amount ("Choose your amount"). Play can only sell products created in
 * advance, so the Android apps keep the fixed packs. The price follows one curve through the fixed packs (so a
 * custom 2,000 costs exactly the $4.99 pack), more Sparks per dollar as amounts grow. The minimum is the $4.99
 * pack (WEB_MIN_PACK_USD): below it Stripe's fixed $0.30 + 7.9% takes 18–38% of the sale (Mohit, 2026-11-26).
 */
export const CUSTOM_PACK_ID = 'sparks_custom';
export const CUSTOM_MIN_CREDITS = 2000;
export const CUSTOM_MAX_CREDITS = 50_000;
/** [Sparks, US$] anchors; prices between anchors are linear, rounded up to the cent. Starts at the $4.99 pack. */
export const CUSTOM_CURVE: ReadonlyArray<readonly [number, number]> = [
  [2000, 4.99],
  [4500, 9.99],
  [10_000, 19.99],
  [50_000, 89.99],
];

/** Price (US$) for a custom amount, or null outside CUSTOM_MIN_CREDITS..CUSTOM_MAX_CREDITS / not an integer. */
export function customPriceUsd(credits: number): number | null {
  if (!Number.isInteger(credits) || credits < CUSTOM_MIN_CREDITS || credits > CUSTOM_MAX_CREDITS) return null;
  for (let i = 1; i < CUSTOM_CURVE.length; i++) {
    const [c0, p0] = CUSTOM_CURVE[i - 1]!;
    const [c1, p1] = CUSTOM_CURVE[i]!;
    // Rounded up to the cent, so every extra Spark costs something and the anchors stay exact.
    if (credits <= c1) return Math.ceil(Math.round((p0 + ((credits - c0) / (c1 - c0)) * (p1 - p0)) * 1e6) / 1e4) / 100;
  }
  return null;
}

/** Most Sparks a budget buys on the custom curve (null below the smallest custom price). */
export function customCreditsForUsd(usd: number): number | null {
  if (!Number.isFinite(usd)) return null;
  const minP = customPriceUsd(CUSTOM_MIN_CREDITS)!;
  if (usd < minP) return null;
  if (usd >= customPriceUsd(CUSTOM_MAX_CREDITS)!) return CUSTOM_MAX_CREDITS;
  let lo = CUSTOM_MIN_CREDITS;
  let hi = CUSTOM_MAX_CREDITS;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (customPriceUsd(mid)! <= usd + 1e-9) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const micros = (usd: number) => Math.round(usd * 1_000_000);

/** What Mohit keeps from one sale, in micro-dollars (integer math: 0.99 never becomes 0.98999…). */
export function netRevenueMicros(provider: PaymentProvider, priceUsd: number, googleFee: number = GOOGLE_FEE): number {
  const price = micros(priceUsd);
  if (provider === 'play') return Math.floor((price * Math.round((1 - googleFee) * 10_000)) / 10_000); // price × (1 − fee)
  return price - Math.ceil(price * STRIPE_FEE.rate) - micros(STRIPE_FEE.fixedUsd); // price − (2.9% × price + $0.30)
}

/** Sparks a price would buy at exactly MARGIN (reference for choosing packs; packs are fixed in PACKS). */
/** Revenue after fees ÷ the AI cost of a pack's Sparks. */
export function marginOf(priceUsd: number, credits: number, provider: PaymentProvider, googleFee: number = GOOGLE_FEE): number {
  return netRevenueMicros(provider, priceUsd, googleFee) / (credits * micros(CREDIT_USD));
}

export function creditsForPrice(priceUsd: number, provider: PaymentProvider = 'play', googleFee: number = GOOGLE_FEE): number {
  return Math.max(0, Math.floor(netRevenueMicros(provider, priceUsd, googleFee) / MARGIN / micros(CREDIT_USD)));
}

export interface PackInfo {
  id: PackId;
  priceUsd: number;
  credits: number;
  provider: PaymentProvider;
}

export function packsFor(provider: PaymentProvider): PackInfo[] {
  return PACKS.filter((p) => provider !== 'stripe' || p.priceUsd >= WEB_MIN_PACK_USD).map((p) => ({
    id: p.id,
    priceUsd: p.priceUsd,
    credits: p.credits,
    provider,
  }));
}

/** Play packs (what the Android apps sell). */
export const PACK_INFO: readonly PackInfo[] = packsFor('play');

/** A custom-amount web pack (Stripe only), or undefined when the amount is out of range. */
export function customPack(credits: unknown): PackInfo | undefined {
  const n = typeof credits === 'string' && /^\d{1,7}$/.test(credits) ? Number(credits) : credits;
  const price = typeof n === 'number' ? customPriceUsd(n) : null;
  return price === null ? undefined : { id: CUSTOM_PACK_ID, priceUsd: price, credits: n as number, provider: 'stripe' };
}

export function packById(id: unknown, provider: PaymentProvider = 'play'): PackInfo | undefined {
  return typeof id === 'string' ? packsFor(provider).find((p) => p.id === id) : undefined;
}

/** How long a pre-check hold on an estimate lives if the process dies before settling. */
export const HOLD_TTL_MS = 5 * 60_000;

/**
 * AI actions one wallet may have running at once. Each holds only its estimate and pays its real cost after, so a
 * burst of parallel actions all fit the balance up front and then cost more than it (the overrun is never charged).
 * Past this many the next one is answered ai_busy (503 + Retry-After), like a busy model.
 */
export const MAX_LIVE_HOLDS = 6;
/** Retry-After (seconds) for a wallet at MAX_LIVE_HOLDS. */
export const HOLDS_BUSY_RETRY_S = 3;

/** User agent token the Android/iOS wrappers append ("MohitGoenkaApp/Android"). */
export const NATIVE_UA_TOKEN = 'MohitGoenkaApp/';

/** Header the native app sends with its app user id (32 lowercase hex chars = 128 random bits). */
export const APP_USER_HEADER = 'x-mg-app-user';
export const APP_USER_RE = /^[0-9a-f]{32}$/;

/** Response headers the kit's credits client reads to update the balance chip. */
export const BALANCE_HEADER = 'X-MG-Credits-Balance';
export const CHARGED_HEADER = 'X-MG-Credits-Charged';
/**
 * One id per AI action, the same on every retry of it (the kit's aiFetchJson sends it). A retry that reaches the
 * server while (or shortly after) the first try ran gets that try's answer, charged once.
 */
export const REQUEST_ID_HEADER = 'X-MG-Request-Id';
export const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
/** How long a finished action's answer is kept for its retries (per instance). */
export const REQUEST_REPLAY_MS = 3 * 60_000;

/** Firestore collections (database "(default)" in public-mohit-260610). */
export const COLLECTIONS = {
  accounts: 'aiCreditAccounts', // doc id = wallet key ("android:<package>:<appUserId>" or "web:<walletId>"); subcollection "ledger"
  purchases: 'aiCreditPurchases', // doc id "<provider>:<sha256(externalId)>" (Play: purchase token; Stripe: checkout session id)
  externalIds: 'aiCreditOrders', // doc id "<provider>:<secondary id>" (Play orderId, Stripe payment intent) — second idempotency key
  starterIps: 'aiCreditStarterIps', // doc id sha256(salt + IP): web starter grants per address
  promos: 'aiCreditPromos', // doc id = normalized promo code; subcollection "redemptions" (doc id = wallet key)
  linkCodes: 'aiCreditLinkCodes', // doc id = sha256(link code): { account, expiresAt, usedAt? } (web browser linking)
  starterBudget: 'aiCreditStarterBudget', // doc id = UTC day "YYYY-MM-DD"; subcollection "shards" (doc id 0..9): { count }
  sync: 'aiCreditSync', // doc id e.g. "play-voided:<package>": { lastRunAt, checkpoint } (background syncs)
  backupCodes: 'aiCreditBackupCodes', // doc id = sha256(backup code): { account, createdAt } (web wallet recovery, one per wallet)
} as const;

/**
 * Gift Sparks (website only): the buyer pays for a pack or a custom amount (same prices and curve, $4.99 minimum)
 * and gets a one-use code instead of the Sparks. The code is a promo code (aiCreditPromos, maxRedemptions 1) that
 * expires after a year and is voided if the payment is refunded or disputed before it is used. Redeemed through
 * the existing "Have a promo code?" field in any app (Android app wallet or browser wallet).
 * Format: 4 groups of 4 from LINK_CODE_ALPHABET (no 0/O/1/I/L), e.g. "K7QM-3XRA-PW9D-HT4N" (~79 random bits).
 */
export const GIFT_CODE_GROUPS = 4;
export const GIFT_CODE_GROUP_LENGTH = 4;
export const GIFT_TTL_MS = 365 * 24 * 60 * 60_000;
/** "K7QM3XRAPW9DHT4N" (typed without dashes) -> "K7QM-3XRA-PW9D-HT4N"; null when it isn't gift-code shaped. */
export function formatGiftCode(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length !== GIFT_CODE_GROUPS * GIFT_CODE_GROUP_LENGTH || ![...s].every((c) => LINK_CODE_ALPHABET.includes(c))) return null;
  return s.match(new RegExp(`.{${GIFT_CODE_GROUP_LENGTH}}`, 'g'))!.join('-');
}

/**
 * Optional tip (website only, never in the Android app: Play policy): "Support Mohit's apps" for one of these US$
 * amounts. The tipper gets Sparks as thanks: what the same money buys on the custom curve (tipCredits).
 */
export const TIP_PACK_ID = 'sparks_tip';
export const TIP_AMOUNTS_USD = [5, 10, 20] as const;
/** Sparks included with a tip of `usd` (the custom-curve amount for that price), or null for an amount not offered. */
export function tipCredits(usd: number): number | null {
  return (TIP_AMOUNTS_USD as readonly number[]).includes(usd) ? customCreditsForUsd(usd) : null;
}
/** The tip "pack" for an offered amount (Stripe only). */
export function tipPack(usd: unknown): PackInfo | undefined {
  const n = typeof usd === 'string' && /^\d{1,3}$/.test(usd) ? Number(usd) : usd;
  const credits = typeof n === 'number' ? tipCredits(n) : null;
  return credits === null ? undefined : { id: TIP_PACK_ID, priceUsd: n as number, credits, provider: 'stripe' };
}
/** The tip pack whose included Sparks are `credits` (fulfilment reads it back from the session metadata). */
export function tipPackByCredits(credits: unknown): PackInfo | undefined {
  const n = typeof credits === 'string' && /^\d{1,7}$/.test(credits) ? Number(credits) : credits;
  return TIP_AMOUNTS_USD.map((usd) => tipPack(usd)!).find((p) => p.credits === n);
}

/**
 * Wallet backup code (website): one long-lived recovery code per web wallet, shown once and stored only as a
 * sha256 hash. Entering it in another browser moves that browser into the wallet (like linking) and replaces the
 * code with a new one. 5 groups of 5 from LINK_CODE_ALPHABET (~124 random bits).
 */
export const BACKUP_CODE_GROUPS = 5;
export const BACKUP_CODE_GROUP_LENGTH = 5;
export const normalizeBackupCode = (raw: string): string => raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Promo codes are case-insensitive: stored and matched upper-case, spaces removed. Letters, digits, dashes. */
/** Link codes ("use your Sparks on another device", web only): 6 characters, no 0/O/1/I/L, 10 minutes, one use. */
export const LINK_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LINK_CODE_LENGTH = 6;
export const LINK_CODE_TTL_MS = 10 * 60_000;
export const normalizeLinkCode = (raw: string): string => raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const PROMO_CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
export const normalizePromoCode = (raw: string): string => raw.trim().toUpperCase().replace(/\s+/g, '');

/** Web wallet cookie: httpOnly, Secure, SameSite=Lax, Domain=.mohitgoenka.com, shared by every app. */
export const WEB_WALLET_COOKIE = 'mg_wallet';
/** 400 days: the longest cookie lifetime Chrome keeps. Renewed on every metered visit. */
export const WEB_WALLET_MAX_AGE_S = 400 * 24 * 60 * 60;
/** Parent domain of every app: one web wallet works in all of them. */
export const WEB_COOKIE_DOMAIN = 'mohitgoenka.com';

/** Older names: web wallets follow the same per-address rule as Android ones (STARTER_PER_IP per STARTER_WINDOW_MS). */
export const WEB_STARTER_PER_IP = STARTER_PER_IP;
export const WEB_STARTER_WINDOW_MS = STARTER_WINDOW_MS;

/**
 * The one switch for web credits, read by every app (cached ~1 min): Firestore doc
 * aiCreditConfig/web { enabled: true }. Off (or missing): the websites stay free, exactly as before.
 * CREDITS_WEB=on|off in the environment overrides it (local dev, tests).
 */
export const WEB_SWITCH_DOC = { collection: 'aiCreditConfig', id: 'web' } as const;

/** Stripe: API version pinned for every request (Managed Payments needs 2025-03-31.basil or later). */
export const STRIPE_API_VERSION = '2025-03-31.basil';
/**
 * Stripe product tax code for the packs: "Artificial Intelligence as a Service (AIaaS) - Cloud Based -
 * Personal Use", one of the codes Managed Payments accepts. Confirm with Stripe before going live.
 */
export const STRIPE_TAX_CODE = 'txcd_10105001';
/**
 * Price lookup keys: bump the version when a pack's credits or product name change (old prices stay for old
 * sessions; archive them in the Dashboard). v2: products named "N Sparks", Terms consent at checkout.
 */
export const stripeLookupKey = (packId: string) => `mg_${packId}_v2`;
/** Terms of service (consent at Stripe Checkout, links in the Sparks sheet). */
export const TERMS_URL = 'https://mohitgoenka.com/terms';
/** Secret Manager secret names (project public-mohit-260610); env vars of the same meaning override them. */
export const STRIPE_SECRETS = {
  apiKey: { secret: 'stripe-secret-key', env: 'CREDITS_STRIPE_SECRET_KEY' },
  webhook: { secret: 'stripe-webhook-secret', env: 'CREDITS_STRIPE_WEBHOOK_SECRET' },
} as const;

/**
 * Owner code (Mohit's own devices use AI without paying; charges are still logged). Set by Mohit in Secret
 * Manager; missing secret = owner enrolment off. Entered once per device/browser in the AI credits sheet.
 */
export const OWNER_CODE_SECRET = { secret: 'credits-owner-code', env: 'CREDITS_OWNER_CODE' } as const;

/**
 * Which store createCredits uses when none is passed. Firestore only on Cloud Run (K_SERVICE), against an emulator
 * (FIRESTORE_EMULATOR_HOST) or when asked (CREDITS_STORE=firestore); CREDITS_STORE=memory, and any local run, test
 * or CI without those, gets memory, so a local app never reads or writes real wallets (round 8: a local Showcase
 * touched the live store). Same rule as the backup and pulse stores.
 */
export function creditStoreKind(env: Record<string, string | undefined> = process.env): 'firestore' | 'memory' {
  if (env.CREDITS_STORE === 'memory') return 'memory';
  if (env.CREDITS_STORE === 'firestore') return 'firestore';
  return env.K_SERVICE || env.FIRESTORE_EMULATOR_HOST ? 'firestore' : 'memory';
}
