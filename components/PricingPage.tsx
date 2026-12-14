import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { EveLogo } from './EveLogo';
import { useOpenRules, useOpenSettings } from './RulesContext';
import { AppFooter, AppHeader, BackIcon, SparklesIcon, isNativeApp, useCredits } from '../ui-kit';

const RESTAURANT_FEATURES = [
  'Daily AI content pack — Instagram, Reel, menu card, email, SMS',
  'Brand voice memory — Eve learns your tone over time',
  'One-click publish to Eve diners — featured in the local index',
  'Reservation deep-links from Eve\u2019s plans (OpenTable, Resy, Tock)',
  'Multi-day analytics — views, plan inclusions, click-throughs',
  'Regenerate until it’s on-brand · up to 40 AI images an hour (4 per pack)',
  'Dish suggestions from what Eve knows of your reviews and food trends',
  'Cancel anytime',
];

const DINER_FEATURES = [
  'Plan as many evenings as you like · Eve paints up to 40 stop cards an hour',
  'Save plans, share by link, replan in one tap',
  'Priority access to new venues + city expansions',
  'Multi-stop walk-throughs with Eve\u2019s voice',
  'Refine plans by voice mid-narration',
  'Cancel anytime',
];

// Subscriptions are off until they're fully wired: checkout carries no brand id and nothing reads
// subscriptionStatus yet, so a payment would unlock nothing. The buttons show "Coming soon" and the server
// refuses checkout (SUBSCRIPTIONS_ENABLED in server.ts). Turn both on together once that's built.
const SUBSCRIPTIONS_ENABLED = false;

interface Props {
  onBack: () => void;
}

export function PricingPage({ onBack }: Props) {
  const openRules = useOpenRules();
  const openSettings = useOpenSettings();
  useEffect(() => {
    document.title = 'Eve · Pricing';
  }, []);

  // Google Play payments policy: no web checkout or prices inside the Android app.
  const native = isNativeApp();
  // Website: Sparks are mentioned only while the server meters this page (the web Sparks switch is on).
  const sparksOn = useCredits().enabled;
  const [loadingTier, setLoadingTier] = useState<'restaurant' | 'diner' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startCheckout = async (tier: 'restaurant' | 'diner') => {
    setError(null);
    setLoadingTier(tier);
    try {
      if (!SUBSCRIPTIONS_ENABLED) throw new Error('Plans aren’t open yet. Everything in Eve works today without one.');
      const res = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier, returnPath: window.location.pathname }),
        signal: AbortSignal.timeout(20_000),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Could not start checkout');
      }
      window.location.href = data.url;
    } catch (e: any) {
      setError(e?.name === 'TimeoutError' ? 'Checkout is taking too long. Please try again.' : e?.message || 'Checkout unavailable. Please try again.');
      setLoadingTier(null);
    }
  };

  return (
    <div className="relative z-10 min-h-dvh flex flex-col">
      <AppHeader
        title="Eve"
        icon={<EveLogo size={26} />}
        onTitleClick={() => { window.location.href = '/'; }}
        titleLabel="Eve home"
        onRules={openRules}
        rulesLabel="How Eve works"
        onSettings={openSettings}
        right={
          <>
          <button
            onClick={onBack}
            className="hit-44 relative p-2 md:p-2.5 h-10 min-w-10 flex items-center justify-center bg-eve-ink-soft rounded-xl border border-white/[0.08] hover:bg-mg-surface-2 transition-all text-xs font-semibold text-eve-cream/70"
            aria-label="Back"
            title="Back"
          >
            <BackIcon size={18} />
          </button>
          </>
        }
      />

      {native ? (
        <main className="flex-1 max-w-xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 text-center">
          <h1 className="font-header text-3xl md:text-4xl leading-tight mb-3 text-eve-cream">
            Plans aren’t available in the app
          </h1>
          <p className="text-eve-cream/70 text-base leading-relaxed mb-7">
            Everything in Eve works right here, no plan needed: plan evenings, talk to Eve, refine and share plans, and make restaurant content packs. New plans, painted stop cards, Eve’s voice and content packs use Sparks ✨. Eve paints up to 40 pictures an hour.
          </p>
          <button
            onClick={onBack}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-base bg-eve-ink-soft text-eve-gold border border-eve-gold/25 hover:bg-mg-surface-2 hover:border-eve-gold/45 transition-all shadow-lg shadow-eve-gold/15"
          >
            <SparklesIcon size={16} />
            Plan an evening
          </button>
        </main>
      ) : (
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 md:py-14">
        <div className="text-center mb-10 md:mb-14">
          <p className="text-mg-2xs tracking-[0.4em] uppercase text-eve-gold/85 mb-3 font-header font-semibold">
            Pricing
          </p>
          <h1 className="font-header text-4xl md:text-6xl leading-[1.05] mb-3 text-eve-cream">
            Simple. Honest. Mostly margin.
          </h1>
          <p className="text-eve-cream/65 text-lg max-w-2xl mx-auto font-serif italic">
            Two products. Pick the side of Eve you live on. Cancel anytime.
          </p>
        </div>

        {error && (
          <div className="max-w-3xl mx-auto mb-6 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
          {/* Diner premium */}
          <article className="rounded-3xl border border-white/10 bg-white/[0.03] backdrop-blur p-6 md:p-8 flex flex-col">
            <p className="text-xs tracking-[0.3em] uppercase text-eve-cream/60 font-header font-semibold mb-2">
              Diner Premium
            </p>
            <div className="flex items-baseline gap-1 mb-3">
              <span className="font-header text-5xl text-eve-cream font-semibold">$4.99</span>
              <span className="text-eve-cream/55 text-sm">/ month</span>
            </div>
            <p className="text-eve-cream/70 text-sm leading-relaxed mb-5">
              For people who don’t want to think about Saturday night ever again.
            </p>
            <ul className="space-y-2 mb-7 flex-1">
              {DINER_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2 text-[0.875rem] text-eve-cream/85">
                  <Check size={14} className="mt-0.5 flex-shrink-0 text-eve-gold" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => startCheckout('diner')}
              disabled={!SUBSCRIPTIONS_ENABLED || loadingTier !== null}
              className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-base bg-eve-ink-soft text-eve-gold border border-eve-gold/25 hover:bg-mg-surface-2 hover:border-eve-gold/45 disabled:opacity-50 ${SUBSCRIPTIONS_ENABLED ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'} transition-all shadow-lg shadow-eve-gold/15`}
            >
              {loadingTier === 'diner' ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Redirecting…
                </>
              ) : (
                <>
                  <SparklesIcon size={16} />
                  {SUBSCRIPTIONS_ENABLED ? 'Start Diner Premium' : 'Coming soon'}
                </>
              )}
            </button>
          </article>

          {/* Restaurant SaaS */}
          <article className="relative rounded-3xl border border-eve-gold/40 bg-gradient-to-br from-eve-gold/[0.06] to-white/[0.02] backdrop-blur p-6 md:p-8 flex flex-col shadow-[0_0_60px_rgba(245,197,66,0.18)]">
            <span className="absolute top-4 right-4 px-2.5 py-1 rounded-full bg-eve-gold/15 border border-eve-gold/40 text-eve-gold text-xs tracking-wide uppercase font-bold">
              Most popular
            </span>
            <p className="text-xs tracking-[0.3em] uppercase text-eve-gold font-header font-semibold mb-2">
              Restaurant Pro
            </p>
            <div className="flex items-baseline gap-1 mb-3">
              <span className="font-header text-5xl text-eve-cream font-semibold">$99</span>
              <span className="text-eve-cream/55 text-sm">/ month / location</span>
            </div>
            <p className="text-eve-cream/70 text-sm leading-relaxed mb-5">
              The marketing department you can’t afford. AI-native, on-brand, in 60 seconds a day.
            </p>
            <ul className="space-y-2 mb-7 flex-1">
              {RESTAURANT_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2 text-[0.875rem] text-eve-cream/85">
                  <Check size={14} className="mt-0.5 flex-shrink-0 text-eve-gold" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => startCheckout('restaurant')}
              disabled={!SUBSCRIPTIONS_ENABLED || loadingTier !== null}
              className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-base bg-eve-gold text-eve-ink hover:bg-yellow-300 disabled:opacity-50 ${SUBSCRIPTIONS_ENABLED ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'} transition-all shadow-[0_0_28px_rgba(245,197,66,0.42)]`}
            >
              {loadingTier === 'restaurant' ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Redirecting…
                </>
              ) : (
                <>
                  <SparklesIcon size={16} />
                  {SUBSCRIPTIONS_ENABLED ? 'Start Restaurant Pro' : 'Coming soon'}
                </>
              )}
            </button>
          </article>
        </div>

        <section className="mt-14 max-w-3xl mx-auto text-center">
          <h2 className="font-header text-2xl md:text-3xl text-eve-cream mb-2">
            Multi-location?
          </h2>
          <p className="text-eve-cream/65 text-base">
            $99 per location, billed monthly. Volume discounts kick in at 5+ locations. <a href="mailto:hello@mohitgoenka.com?subject=Eve%20Multi-Location" className="text-eve-gold hover:text-yellow-300 underline decoration-dotted underline-offset-2">Email us</a>.
          </p>
        </section>

        <section className="mt-12 max-w-3xl mx-auto">
          <h3 className="font-header text-xl text-eve-cream mb-3 text-center">FAQ</h3>
          <div className="space-y-3">
            <details className="rounded-2xl bg-white/[0.03] border border-white/10 px-5 py-4 group">
              <summary className="cursor-pointer text-eve-cream/95 font-medium text-sm">Do I have to know how to write to use Restaurant Pro?</summary>
              <p className="mt-2 text-eve-cream/70 text-sm leading-relaxed">No. Eve infers your cuisine, brand voice, and signature dishes from your name and city. You can edit if you want — most people don’t.</p>
            </details>
            <details className="rounded-2xl bg-white/[0.03] border border-white/10 px-5 py-4 group">
              <summary className="cursor-pointer text-eve-cream/95 font-medium text-sm">Do you charge per content pack generated?</summary>
              <p className="mt-2 text-eve-cream/70 text-sm leading-relaxed">No. $99 covers your content packs every month, on every location. Each pack paints 4 images and Eve makes up to 40 images an hour, so you can regenerate tonight’s dish up to 10 times an hour until it feels right.</p>
            </details>
            <details className="rounded-2xl bg-white/[0.03] border border-white/10 px-5 py-4 group">
              <summary className="cursor-pointer text-eve-cream/95 font-medium text-sm">Can I cancel anytime?</summary>
              <p className="mt-2 text-eve-cream/70 text-sm leading-relaxed">Yes. One click. No "we’d hate to see you go" obstacle course.</p>
            </details>
            <details className="rounded-2xl bg-white/[0.03] border border-white/10 px-5 py-4 group">
              <summary className="cursor-pointer text-eve-cream/95 font-medium text-sm">Do I need Diner Premium to plan evenings?</summary>
              <p className="mt-2 text-eve-cream/70 text-sm leading-relaxed">
                No. Planning, refining and sharing evenings all work today without a plan.
                {sparksOn ? ' New plans, painted stop cards and Eve’s voice use Sparks ✨.' : ''}
              </p>
            </details>
          </div>
        </section>
      </main>
      )}

      <AppFooter>
        <p className="flex flex-wrap items-center justify-center text-xs text-white/55 italic font-serif">
          <span className="px-2">Yours, quietly.</span>
          <a href="/" className="inline-flex min-h-11 items-center px-2 hover:text-eve-cream">Eve home</a>
          <a href="/restaurant" className="inline-flex min-h-11 items-center px-2 hover:text-eve-cream">For restaurants</a>
        </p>
      </AppFooter>
    </div>
  );
}
