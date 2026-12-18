/* generated from app-platform/ui-kit — edit there and re-sync. */
import { Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { cx } from '../utils/cx';
import {
  AI_CREDIT_PACKS,
  AI_STARTER_CREDITS,
  creditsEnabled,
  getCreditsState,
  initCredits,
  openCreditsSheet,
  subscribeCredits,
} from '../utils/credits';
import type { CreditsState } from '../utils/credits';
import { isNativeApp } from '../utils/native';
import { creditsPlatform, nativeSparksRuleItems } from '../utils/creditsSheetParts';
import { SparklesIcon } from './icons';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { enableLocalAiSetting } from '../utils/localAiSetting';
import type { RuleSection } from './RulesOverlay';

/** Live credits state (balance, products, sheet). Re-renders on change. */
export function useCredits(): CreditsState {
  return useSyncExternalStore(subscribeCredits, getCreditsState, getCreditsState);
}

const fmt = (n: number) => n.toLocaleString();

export interface CreditsChipProps {
  className?: string;
}

/**
 * Balance pill for the AppHeader `right` slot. Renders nothing on the website (or an app build without
 * the credits bridge). Tap = open the "Get AI credits" sheet.
 */
export function CreditsChip({ className }: CreditsChipProps) {
  const s = useCredits();
  if (!s.enabled) return null;
  const low = !s.owner && s.balance !== null && s.balance < 20;
  const label = s.owner ? 'Sparks: unlimited' : s.balance === null ? 'Sparks' : `${fmt(s.balance)} Sparks`;
  return (
    <button
      type="button"
      onClick={() => openCreditsSheet('manual')}
      aria-label={label + ', get more'}
      title="Sparks"
      className={cx(
        'relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold tabular-nums transition-colors before:absolute before:-inset-2 before:content-[""]',
        low ? 'border-mg-warning/50 bg-mg-warning/10 text-amber-200 hover:bg-mg-warning/20' : 'border-mg-gold/30 bg-mg-gold/10 text-mg-gold hover:bg-mg-gold/20',
        className,
      )}
    >
      <SparklesIcon size={14} />
      <span>{s.owner ? '∞' : s.balance === null ? '…' : fmt(s.balance)}</span>
    </button>
  );
}


/**
 * Mount once near the root (inside ToastProvider). Loads the balance, finishes purchases (Play: unconsumed
 * tokens; web: the return from Stripe Checkout) and hosts the sheet. Renders nothing while the server
 * doesn't meter this page (the website with the web credits switch off).
 */
export function AiCreditsHost() {
  useEffect(() => {
    enableLocalAiSetting(); // an app with Sparks has AI features: Settings shows "Use this device's AI"
    initCredits();
    // The native shim is injected at document start, but be tolerant of a late bridge.
    if (!creditsEnabled() && isNativeApp()) {
      const t = setTimeout(initCredits, 1500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, []);
  const s = useCredits();
  return s.enabled ? <CreditsSheet /> : null;
}

const CreditsSheetImpl = /* @__PURE__ */ lazyWithRetry(() => import('./CreditsSheet'));

/**
 * The "Get Sparks" sheet (AiCreditsHost renders it; use directly only if you don't mount the host). Its forms are in
 * their own chunk, loaded the first time the sheet opens; after that it stays mounted, so it closes with its animation
 * and keeps what was typed, as before.
 */
export function CreditsSheet() {
  const open = useCredits().sheetOpen;
  const [used, setUsed] = useState(open);
  if (open && !used) setUsed(true);
  if (!used) return null;
  return (
    <Suspense fallback={null}>
      <CreditsSheetImpl />
    </Suspense>
  );
}

/**
 * Rules-overlay section about AI credits — only in the Android app (empty array on the website):
 *   const APP_RULES = [...rules, ...aiCreditsRuleSections()];
 */
export function aiCreditsRuleSections(): RuleSection[] {
  if (!isNativeApp()) {
    // Website: only on pages that meter AI (the web switch on). One wallet per browser, shared by every app.
    const st = getCreditsState();
    if (!creditsEnabled() || (st.loaded && !st.enabled)) return [];
    return [
      {
        title: 'Sparks',
        icon: '✨',
        items: [
          `The magic features (freshly made rounds, custom themes and more) use Sparks ✨. New visitors get ${AI_STARTER_CREDITS} free Sparks to start (while the free daily allowance lasts); your balance is the ✨ chip at the top.`,
          'Each one uses a few Sparks, based on what it really costs to make, and the chip shows what was used. Repeats are free, and everything else is always free.',
          'Tap the chip to get more; payment is handled securely by Stripe. Your Sparks work in every one of these apps in this browser.',
          'Using another device? Tap the chip, then link your browsers with a one-time code to share one balance.',
          'Save a backup code (tap the chip) so you can bring your Sparks back if this browser’s data is cleared. Keep it private: anyone with it can move your Sparks.',
          'You can also give Sparks as a gift: you get a one-use code, valid for 1 year, to give to someone.',
          'Have a promo code? Tap the chip, then “Have a promo code?”.',
          'Sparks are kept in this browser: clearing its site data for mohitgoenka.com, or 400 days without use, removes them.',
        ],
      },
    ];
  }
  // Android: packs, Google Play, promo codes. iOS: none of those (Apple requires its own in-app purchase).
  return [{ title: 'Sparks', icon: '✨', items: nativeSparksRuleItems(creditsPlatform() === 'ios' ? 'ios' : 'android', AI_STARTER_CREDITS, AI_CREDIT_PACKS) }];
}
