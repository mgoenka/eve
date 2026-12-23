import { useEffect, useRef, useState } from 'react';
import { RotateCcw, ChefHat, Lightbulb, Loader2, ShoppingBag, TrendingUp, Link as LinkIcon } from 'lucide-react';
import { CheckIcon, CopyIcon, DownloadIcon, SendIcon } from '../ui-kit/components/icons';
import { CUISINES, DEMO_RESTAURANTS, DEMO_SHOPS, SHOP_CATEGORIES } from '../constants';
import type { Cuisine, ContentPack, RestaurantBrand } from '../types';
import { generateContentPack, postSpecial, restaurantMetrics, synthesize, suggestSpecial } from '../services/eveService';
import type { SuggestSpecialResponse } from '../services/eveService';
import { EveLogo } from './EveLogo';
import { brandKey, loadBrand, saveBrand, shouldSaveBrand } from '../lib/brandStore';
import { useOpenRules, useOpenSettings } from './RulesContext';
import { AppFooter, AppHeader, CreditsChip, IconButton, ReportContentButton, SparklesIcon, isNativeApp, speculativeAiAllowed, trackPulse, useCredits } from '../ui-kit';

interface Props {
  onSwitchToDiner: () => void;
  /** 'shop': the Shops studio (Settings → Shops): a shop's product of the day instead of a restaurant's dish. */
  kind?: 'restaurant' | 'shop';
}

/** Everything the page says that differs between a restaurant and a shop. */
const WORDS = {
  restaurant: {
    home: '/restaurant',
    title: 'restaurants',
    titleLabel: 'Eve · For Restaurants',
    eyebrow: 'For restaurants',
    intro:
      'Tell Eve who you are. Skip the rest. From what you tell her and what she already knows of your reviews and food trends (no live search), she puts together a complete content pack — Instagram, Reel, menu card, email, SMS — in your voice. Use them anywhere.',
    yours: 'Your restaurant',
    name: 'Restaurant name',
    category: 'Cuisine',
    categoryHint: 'Eve infers from name + city',
    signature: 'Signature dishes',
    todayQ: "What's on tonight?",
    todayHint: 'Optional. Leave blank and Eve picks one from what she already knows of your reviews and food trends.',
    item: 'Dish name',
    itemPicking: 'Eve is picking a dish…',
    note: "Tonight's note",
    notePlaceholder: 'e.g. Made with the new spice blend, small batch',
    basis: (fromReviews: boolean) => (fromReviews ? 'what she knows diners praise here' : 'food trends she knows'),
    generate: 'Generate tonight\u2019s look',
    regenerate: 'Regenerate tonight\u2019s look',
    different: 'Different dish',
    differentTitle: 'Ask Eve for a different dish',
    differentError: 'Eve couldn\u2019t pick another dish just now. Try again.',
    generateError: 'Eve could not put tonight together.',
    card: 'Menu card',
    cardFile: 'menu',
    cardReport: 'Report this menu card',
    picture: 'AI-generated photo of the dish',
    footer: 'Tomorrow night, drop a new dish — Eve does this again, on brand, in 60 seconds.',
    igTaken: 'This restaurant is already connected to a different Instagram account from another device.',
  },
  shop: {
    home: '/shop',
    title: 'shops',
    titleLabel: 'Eve · For Shops',
    eyebrow: 'For shops',
    intro:
      'Sarees, clothes, crafts or anything else you sell. Tell Eve your shop and city and skip the rest. From what you tell her and what she already knows of your shop, the season and the festivals coming up (no live search), she puts together a complete content pack for today’s product — Instagram, Reel, price card, email, SMS — in your voice.',
    yours: 'Your shop',
    name: 'Shop name',
    category: 'What you sell',
    categoryHint: 'e.g. Banarasi silk sarees',
    signature: 'Known for',
    todayQ: 'What are you featuring today?',
    todayHint: 'Optional. Leave blank and Eve picks a product from what she knows of your shop and the season.',
    item: 'Product',
    itemPicking: 'Eve is picking a product…',
    note: 'Details',
    notePlaceholder: 'e.g. Pure katan silk, real zari border, deep maroon, one piece only',
    basis: (fromReviews: boolean) => (fromReviews ? 'what she knows customers praise here' : 'the season and what’s in demand'),
    generate: 'Generate today\u2019s look',
    regenerate: 'Regenerate today\u2019s look',
    different: 'Different product',
    differentTitle: 'Ask Eve for a different product',
    differentError: 'Eve couldn\u2019t pick another product just now. Try again.',
    generateError: 'Eve could not put today’s look together.',
    card: 'Price card',
    cardFile: 'price-card',
    cardReport: 'Report this price card',
    picture: 'AI-generated photo of the product',
    footer: 'Tomorrow, feature a new piece — Eve does this again, on brand, in 60 seconds.',
    igTaken: 'This shop is already connected to a different Instagram account from another device.',
  },
} as const;


// lucide-react 1.x dropped brand marks, so the Instagram glyph lives here.
function InstagramGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

// AI output is untrusted: the email body arrives as HTML, so it is parsed in
// an inert document (no scripts run, nothing loads) and shown as plain text.
function emailParagraphs(html: string): string[] {
  try {
    const doc = new DOMParser().parseFromString(html || '', 'text/html');
    const paras = [...doc.body.querySelectorAll('p')].map((p) => (p.textContent || '').trim()).filter(Boolean);
    return paras.length ? paras : [(doc.body.textContent || '').trim()];
  } catch {
    return [String(html || '').replace(/<[^>]+>/g, '')];
  }
}

/** What the user saw of Eve's dish suggestion, for a content report. */
function suggestionText(s: SuggestSpecialResponse): string {
  const alts = (s.alternatives || []).map((a) => `${a.dishName}: ${a.rationale}`).join('; ');
  return [
    `Suggested special: ${s.dishName}`,
    s.dishDescription,
    `Why: ${s.rationale}`,
    alts && `Alternatives: ${alts}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** File extension for a picture's type (the pack's pictures are JPEGs; older ones were PNGs). */
function imageExt(mime: string | undefined): string {
  return mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
}

function downloadDataUrl(filename: string, mime: string, base64: string) {
  const link = document.createElement('a');
  link.href = `data:${mime};base64,${base64}`;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Render placeholder-styled value when the field still equals the suggestion
// the user can either accept or overwrite.
function ghostClass(value: string, ghost: string): string {
  const isGhost = !value || value === ghost;
  return isGhost
    ? 'text-eve-cream/55 italic font-serif placeholder:text-eve-cream/60'
    : 'text-eve-cream placeholder:text-eve-cream/60 placeholder:italic placeholder:font-serif';
}

export function RestaurantView({ onSwitchToDiner, kind = 'restaurant' }: Props) {
  const openRules = useOpenRules();
  const openSettings = useOpenSettings();
  const isShop = kind === 'shop';
  const W = WORDS[kind];
  const demos = isShop ? DEMO_SHOPS : DEMO_RESTAURANTS;
  const [stored] = useState(() => loadBrand(kind));
  const seed = demos[0];

  const [name, setName] = useState(stored?.name || seed.name);
  const [city, setCity] = useState(stored?.city || seed.city);
  const [cuisine, setCuisine] = useState<Cuisine>(stored?.cuisine || seed.cuisine);
  const [voice, setVoice] = useState(stored?.voice || seed.voice);
  const [signature, setSignature] = useState(stored?.signatureDishes || seed.signatureDishes);

  const [dishName, setDishName] = useState('');
  const [dishDescription, setDishDescription] = useState('');

  const [generating, setGenerating] = useState(false);
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [reelAudio, setReelAudio] = useState<string | null>(null);
  const [posted, setPosted] = useState(false);
  // Free AI test mode: the server stored nothing, so the button must not claim the special is live.
  const [postedTest, setPostedTest] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<SuggestSpecialResponse | null>(null);
  // Real numbers from Eve's dining index for this restaurant (last 7 days), shown once it has published.
  const [evePulse, setEvePulse] = useState<{ published: number; picked: number } | null>(null);
  const loadPulse = (n: string, c: string) =>
    restaurantMetrics(n, c)
      .then((m) => {
        if (m.totals.specialsPublished > 0) setEvePulse({ published: m.totals.specialsPublished, picked: m.totals.planInclusions });
      })
      .catch(() => {});
  // Instagram connection state — pulled from server brand doc.
  const [igConnected, setIgConnected] = useState<boolean>(false);
  const [igPublishing, setIgPublishing] = useState<boolean>(false);
  // "Connect IG" only when the server can complete the Meta OAuth, and not in
  // the Android app (Facebook login doesn't run inside a WebView).
  const [igAvailable, setIgAvailable] = useState<boolean>(false);

  // Stable brand id: slugified "name-city"
  const brandId = `${isShop ? 'shop-' : ''}${(name || 'eve').toLowerCase()}-${(city || 'brand').toLowerCase()}`
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  // Fetch brand from server on mount + when name/city stabilize. Reads
  // Instagram-connected state and any other server-side brand info.
  useEffect(() => {
    if (!name.trim() || !city.trim()) return;
    let cancelled = false;
    // Looked up once typing pauses (not on every key), for the restaurant named now.
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/restaurant/brand/${encodeURIComponent(brandId)}`, { signal: AbortSignal.timeout(15_000) });
        const data = (await res.json()) as { brand?: any; instagramAvailable?: boolean };
        if (cancelled) return;
        setIgAvailable(!!data.instagramAvailable && !isNativeApp());
        // Server brand existence implies the IG token is on the server side.
        // We expose only a boolean to the client.
        // Another restaurant typed in: its own state, so "Post to Instagram" never uses the previous one's link.
        setIgConnected(!!data.brand?.igConnected);
      } catch {}
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [brandId, name, city]);

  // After the IG OAuth callback redirects back with ?ig=connected, refresh.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const igStatus = sp.get('ig');
    if (!igStatus) return;
    if (igStatus === 'connected') setIgConnected(true);
    else
      setError(
        igStatus === 'taken'
          ? W.igTaken
          : igStatus === 'no_business_account'
            ? 'Instagram connected, but no Instagram business account was found. Switch the account to a business or creator account and try again.'
            : 'Instagram couldn\u2019t be connected just now. Please try again.'
      );
    // Drop the param from the URL once we've consumed it.
    sp.delete('ig');
    const cleanUrl = `${window.location.pathname}${sp.toString() ? `?${sp.toString()}` : ''}`;
    window.history.replaceState(window.history.state, '', cleanUrl);
  }, []);

  // Making the kit can take a minute or two (images): the user can cancel it.
  const generateAbortRef = useRef<AbortController | null>(null);

  // Brand auto-save on edit (so localStorage is always in sync). Opening the page writes nothing: the demo brand
  // it starts with on a new device, or a profile a sync just filled in, is never written (see shouldSaveBrand).
  useEffect(() => {
    const next = { name, city, cuisine, voice, signatureDishes: signature };
    if (shouldSaveBrand(next, loadBrand(kind), seed)) saveBrand(next, kind);
  }, [name, city, cuisine, voice, signature]); // eslint-disable-line react-hooks/exhaustive-deps

  // The profile changed in another tab or came in from another device (the kit's backup sync fires 'storage'):
  // show it, so the next edit builds on it instead of writing the old one back.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== brandKey(kind)) return;
      const b = loadBrand(kind);
      if (!b) return;
      setName(b.name || seed.name);
      setCity(b.city || seed.city);
      setCuisine(b.cuisine || seed.cuisine);
      setVoice(b.voice || seed.voice);
      setSignature(b.signatureDishes || seed.signatureDishes);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-suggest a special the moment we have a name + city. The dish becomes
  // a placeholder the user can either keep or overwrite. Runs once.
  const autoSuggestedRef = useRef(false);
  // A demo chip asks again for its restaurant (bumps this); a suggestion for an earlier restaurant is dropped.
  const [suggestNonce, setSuggestNonce] = useState(0);
  const suggestSeqRef = useRef(0);
  // Speculative: waits for the Sparks balance and runs only when it can't spend Sparks the user didn't choose to.
  const creditsLoaded = useCredits().loaded;
  useEffect(() => {
    if (autoSuggestedRef.current) return;
    if (!name.trim() || !city.trim()) return;
    if (!speculativeAiAllowed()) return;
    autoSuggestedRef.current = true;
    const seq = ++suggestSeqRef.current;
    setSuggesting(true);
    // Automatic on page open: never pops the AI-credits sheet (Android app).
    suggestSpecial(
      {
        restaurantName: name.trim(),
        city: city.trim(),
        cuisine,
        signatureDishes: signature,
        kind,
      },
      { background: true }
    )
      .then((result) => {
        if (seq !== suggestSeqRef.current) return;
        setSuggestion(result);
        // Only fill what is still empty now: a dish typed while Eve was reading stays.
        setDishName((cur) => cur || result.dishName);
        setDishDescription((cur) => cur || result.dishDescription);
      })
      .catch(() => {})
      .finally(() => {
        if (seq === suggestSeqRef.current) setSuggesting(false);
      });
  }, [creditsLoaded, suggestNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const generatingRef = useRef(false);
  const generate = async () => {
    // Two taps in one frame both see generating false: the ref keeps it to one charged kit.
    if (generatingRef.current) return;
    generatingRef.current = true;
    // "Regenerate" asks for a new pack; a first generate may reuse an
    // identical one the server already made.
    const regenerating = !!pack;
    setError(null);
    setPack(null);
    setReelAudio(null);
    setPosted(false);
    setEvePulse(null);
    const ctrl = new AbortController();
    generateAbortRef.current = ctrl;
    setGenerating(true);
    try {
      // If the user didn't fill in a dish, do the magic behind the scenes:
      // Eve picks a dish (from what she already knows; no live search), then generate. Dish input is
      // never required.
      let useDish = dishName.trim();
      let useDesc = dishDescription.trim();
      if (!useDish) {
        const result = await suggestSpecial({
          restaurantName: name.trim(),
          city: city.trim(),
          cuisine,
          signatureDishes: signature,
          kind,
        }, { signal: ctrl.signal });
        useDish = result.dishName;
        useDesc = result.dishDescription;
        setSuggestion(result);
        setDishName(useDish);
        setDishDescription(useDesc);
      }

      const result = await generateContentPack({
        dishName: useDish,
        dishDescription: useDesc,
        restaurantName: name.trim(),
        cuisine,
        voice,
        city,
        signatureDishes: signature,
        kind,
        fresh: regenerating,
      }, { signal: ctrl.signal });
      setPack(result);
      trackPulse('use', isShop ? 'shop-pack' : 'content-pack'); // a content pack made (usage counts, nothing personal)

      if (result.reel.fullVoiceoverScript) {
        synthesize(result.reel.fullVoiceoverScript, 'reel')
          .then((audio) => setReelAudio(`data:${audio.audioMime};base64,${audio.audioData}`))
          .catch(() => {});
      }
    } catch (err: any) {
      if (!ctrl.signal.aborted) setError(err?.message || W.generateError);
    } finally {
      if (generateAbortRef.current === ctrl) generateAbortRef.current = null;
      generatingRef.current = false;
      setGenerating(false);
    }
  };

  const pickingRef = useRef(false);
  const pickDifferent = async () => {
    // One charged suggestion at a time (a double tap, or while the first one is still loading).
    if (suggesting || pickingRef.current) return;
    pickingRef.current = true;
    const seq = ++suggestSeqRef.current;
    setError(null);
    setSuggesting(true);
    try {
      const result = await suggestSpecial({
        restaurantName: name.trim(),
        city: city.trim(),
        cuisine,
        signatureDishes: signature,
        kind,
        fresh: true,
      });
      if (seq !== suggestSeqRef.current) return;
      setSuggestion(result);
      setDishName(result.dishName);
      setDishDescription(result.dishDescription);
      setPack(null);
    } catch (err: any) {
      if (seq === suggestSeqRef.current) setError(err?.message || W.differentError);
    } finally {
      pickingRef.current = false;
      if (seq === suggestSeqRef.current) setSuggesting(false);
    }
  };

  // Real Instagram Graph API publish via the server. The server has the
  // long-lived page token + IG Business Account id stored against this
  // brandId. Falls back to copy-share if it errors out.
  const publishToInstagramAPI = async () => {
    if (!pack) return;
    if (!pack.instagramPost.imageData) {
      copyAndDownloadFallback(
        `${pack.instagramPost.caption}\n\n${pack.instagramPost.hashtags.map((h) => '#' + h).join(' ')}`
      );
      return;
    }
    setIgPublishing(true);
    try {
      // Upload the base64 image to a temporary URL the Graph API can fetch.
      // For now we use a data URL; a hardened version would push the bytes
      // to GCS and pass the public https URL.
      const imageUrl = `data:${pack.instagramPost.imageMime || 'image/png'};base64,${pack.instagramPost.imageData}`;
      const caption = `${pack.instagramPost.caption}\n\n${pack.instagramPost.hashtags
        .map((h) => '#' + h)
        .join(' ')}`;
      const res = await fetch('/api/instagram/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brandId, imageUrl, caption }),
        // The server's two Meta calls end within 45 s each; past that, fall back to sharing.
        signal: AbortSignal.timeout(100_000),
      });
      const data = (await res.json()) as { ok?: boolean; mediaId?: string; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `Publish failed (${res.status})`);
      setCopied('ig_published');
      setTimeout(() => setCopied(null), 3000);
    } catch (err: any) {
      console.warn('[ig] direct publish failed, falling back to share:', err?.message || err);
      const text = `${pack.instagramPost.caption}\n\n${pack.instagramPost.hashtags
        .map((h) => '#' + h)
        .join(' ')}`;
      copyAndDownloadFallback(text);
    } finally {
      setIgPublishing(false);
    }
  };

  const openInstagramShare = () => {
    if (!pack) return;
    const text = `${pack.instagramPost.caption}\n\n${pack.instagramPost.hashtags
      .map((h) => '#' + h)
      .join(' ')}`;
    if (pack.instagramPost.imageData && pack.instagramPost.imageMime) {
      try {
        const byteString = atob(pack.instagramPost.imageData);
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
        const blob = new Blob([ab], { type: pack.instagramPost.imageMime });
        const file = new File([blob], `${pack.dishName.replace(/\s+/g, '-')}.${imageExt(pack.instagramPost.imageMime)}`, {
          type: pack.instagramPost.imageMime,
        });
        const navAny = navigator as any;
        if (navAny.canShare?.({ files: [file] })) {
          navAny
            .share({ files: [file], text, title: pack.dishName })
            // Closing the share sheet is not a failure: no download, no Instagram tab.
            .catch((e: unknown) => { if ((e as { name?: string })?.name !== 'AbortError') copyAndDownloadFallback(text); });
          return;
        }
      } catch {}
    }
    copyAndDownloadFallback(text);
  };

  const copyAndDownloadFallback = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ig_share');
      setTimeout(() => setCopied(null), 2400);
    } catch {}
    if (pack?.instagramPost.imageData && pack.instagramPost.imageMime) {
      downloadDataUrl(
        `${pack.dishName.replace(/\s+/g, '-')}-ig.${imageExt(pack.instagramPost.imageMime)}`,
        pack.instagramPost.imageMime,
        pack.instagramPost.imageData
      );
    }
    setTimeout(() => {
      window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
    }, 800);
  };

  // One publish at a time: a second tap while the first is on its way would post the special twice.
  const publishingRef = useRef(false);
  const [publishing, setPublishing] = useState(false);
  const publishToEve = async () => {
    if (!pack || posted || publishingRef.current) return;
    publishingRef.current = true;
    setPublishing(true);
    try {
      const result = await postSpecial({
        restaurantName: name.trim(),
        city: city.trim(),
        cuisine,
        dishName: pack.dishName,
        caption: pack.instagramPost.caption,
        imageData: pack.instagramPost.imageData,
        imageMime: pack.instagramPost.imageMime,
      });
      setPosted(true);
      setPostedTest(!!result?.testMode);
      if (!result?.testMode) void loadPulse(name.trim(), city.trim());
    } catch (err: any) {
      setError(err?.message || 'Publish failed');
    } finally {
      publishingRef.current = false;
      setPublishing(false);
    }
  };

  const copyToClipboard = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1600);
    } catch {}
  };

  // Single unified page: brand setup + tonight's dish + content pack.
  return (
    <div className="relative z-10 min-h-dvh flex flex-col">
      <AppHeader
        title={<>Eve<span className="hidden md:inline"> · {W.title}</span></>}
        icon={<EveLogo size={26} />}
        onTitleClick={() => { window.location.href = W.home; }}
        titleLabel={W.titleLabel}
        onRules={openRules}
        rulesLabel="How Eve works"
        onSettings={openSettings}
        right={
          <>
          <CreditsChip />
          <IconButton
            onClick={onSwitchToDiner}
            aria-label="For diners"
            title="For diners"
          >
            <SparklesIcon size={18} className="text-eve-cream/70" />
          </IconButton>
          </>
        }
      />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 md:px-8 py-8">
        <div className="mb-7">
          <p className="text-mg-2xs tracking-wide text-eve-gold/80 italic font-serif mb-2">
            {W.eyebrow}
          </p>
          <h1 className="font-serif text-4xl md:text-5xl leading-tight">
            {isShop ? (
              <>
                <span className="text-eve-cream">Every piece, </span>
                <span className="text-shimmer italic">told beautifully.</span>
              </>
            ) : (
              <>
                <span className="text-eve-cream">Every <span className="italic"><span className="text-shimmer">eve</span><span className="text-eve-cream/95">ning</span></span>, </span>
                <span className="text-shimmer italic">told beautifully.</span>
              </>
            )}
          </h1>
          <p className="mt-3 text-eve-cream/70 text-base leading-relaxed max-w-2xl font-serif italic">
            {W.intro}
          </p>
        </div>

        {/* BRAND + DISH (single block) */}
        <section className="rounded-3xl border border-white/10 bg-white/[0.03] backdrop-blur p-6 md:p-8">
          <p className="text-xs tracking-wide text-eve-gold/80 italic font-serif mb-1">
            {W.yours}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
            <div>
              <label htmlFor="rv-name" className="block text-xs tracking-wide text-eve-cream/65 font-medium mb-1.5">
                {W.name}
              </label>
              <input
                  id="rv-name"
                type="text"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
                onFocus={(e) => { if (e.target.value === seed.name) e.target.select(); }}
                placeholder={seed.name}
                className={`w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-eve-gold focus:outline-none text-[0.9375rem] ${ghostClass(name, seed.name)}`}
              />
            </div>
            <div>
              <label htmlFor="rv-city" className="block text-xs tracking-wide text-eve-cream/65 font-medium mb-1.5">
                City or area
              </label>
              <input
                  id="rv-city"
                type="text"
                value={city}
                maxLength={120}
                onChange={(e) => setCity(e.target.value)}
                onFocus={(e) => { if (e.target.value === seed.city) e.target.select(); }}
                placeholder={seed.city}
                className={`w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-eve-gold focus:outline-none text-[0.9375rem] ${ghostClass(city, seed.city)}`}
              />
            </div>
            <div>
              <label htmlFor="rv-cuisine" className="block text-xs tracking-wide text-eve-cream/65 font-medium mb-1.5">
                {W.category} <span className="opacity-75">(optional — Eve will infer)</span>
              </label>
              <input
                  id="rv-cuisine"
                type="text"
                value={cuisine}
                maxLength={40}
                onChange={(e) => setCuisine(e.target.value as Cuisine)}
                onFocus={(e) => { if (e.target.value === seed.cuisine) e.target.select(); }}
                placeholder={W.categoryHint}
                list={isShop ? 'shop-category-suggestions' : 'restaurant-cuisine-suggestions'}
                className={`w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-eve-gold focus:outline-none text-[0.9375rem] ${ghostClass(cuisine, seed.cuisine)}`}
              />
              {isShop ? (
                <datalist id="shop-category-suggestions">
                  {SHOP_CATEGORIES.map((c) => (<option key={c} value={c} />))}
                </datalist>
              ) : (
                <datalist id="restaurant-cuisine-suggestions">
                  {CUISINES.map((c) => (<option key={c.id} value={c.id} />))}
                </datalist>
              )}
            </div>
            <div>
              <label htmlFor="rv-voice" className="block text-xs tracking-wide text-eve-cream/65 font-medium mb-1.5">
                Brand voice <span className="opacity-75">(optional)</span>
              </label>
              {/* Grows with its text (two lines at least), like Signature dishes: one line showed only a brand voice's first words. */}
              <textarea
                  id="rv-voice"
                rows={2}
                value={voice}
                maxLength={300}
                onChange={(e) => setVoice(e.target.value)}
                onFocus={(e) => { if (e.target.value === seed.voice) e.target.select(); }}
                placeholder={seed.voice}
                className={`w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-eve-gold focus:outline-none text-[0.9375rem] leading-relaxed resize-none field-sizing-content min-h-[4.75rem] max-h-60 ${ghostClass(voice, seed.voice)}`}
              />
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="rv-signature" className="block text-xs tracking-wide text-eve-cream/65 font-medium mb-1.5">
              {W.signature} <span className="opacity-75">(optional)</span>
            </label>
            <textarea
                  id="rv-signature"
              rows={2}
              value={signature}
              maxLength={400}
              onChange={(e) => setSignature(e.target.value)}
              onFocus={(e) => { if (e.target.value === seed.signatureDishes) e.target.select(); }}
              placeholder={seed.signatureDishes}
              className={`w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-eve-gold focus:outline-none text-[0.9375rem] leading-relaxed resize-none field-sizing-content min-h-[4.75rem] max-h-60 ${ghostClass(signature, seed.signatureDishes)}`}
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {/* A–Z (pick lists are alphabetical); DEMO_RESTAURANTS[0] stays the placeholder seed. */}
            {[...demos].sort((a, b) => a.name.localeCompare(b.name)).map((d) => (
              <button
                key={d.id}
                onClick={() => {
                  setName(d.name);
                  setCity(d.city);
                  setCuisine(d.cuisine);
                  setVoice(d.voice);
                  setSignature(d.signatureDishes);
                  setDishName('');
                  setDishDescription('');
                  setSuggestion(null);
                  setPack(null);
                  setPosted(false);
                  setEvePulse(null);
                  // Eve suggests a dish for this restaurant too (the auto-suggest only ran for the first one before).
                  autoSuggestedRef.current = false;
                  suggestSeqRef.current++;
                  setSuggesting(false);
                  setSuggestNonce((n) => n + 1);
                }}
                className="hit-44 relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-eve-cream/70 hover:text-eve-cream"
              >
                <SparklesIcon size={12} />
                {d.name}
              </button>
            ))}
          </div>

          {/* WHAT'S ON TONIGHT — same page, just before Generate button */}
          <div className="mt-7 pt-7 border-t border-white/10">
            <p className="text-xs tracking-wide text-eve-gold/80 italic font-serif mb-1">
              {W.todayQ}
            </p>
            <p className="text-[0.8125rem] text-eve-cream/65 italic font-serif mb-3">
              {W.todayHint}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1">
                <label htmlFor="rv-dish" className="block text-xs tracking-wide text-eve-cream/65 font-medium mb-1.5">
                  {W.item}
                </label>
                <input
                  id="rv-dish"
                  value={dishName}
                  maxLength={80}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder={suggesting ? W.itemPicking : (suggestion?.dishName || 'Eve will pick one')}
                  className={`w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-eve-gold focus:outline-none text-[0.9375rem] ${
                    !dishName
                      ? 'text-eve-cream placeholder:text-eve-cream/55 placeholder:italic placeholder:font-serif'
                      : 'text-eve-cream'
                  }`}
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="rv-note" className="block text-xs tracking-wide text-eve-cream/65 font-medium mb-1.5">
                  {W.note} <span className="opacity-75">(optional)</span>
                </label>
                {/* Grows with its text (two lines at least): Eve's note is a sentence or two, and one line cut it off. */}
                <textarea
                  id="rv-note"
                  rows={2}
                  value={dishDescription}
                  maxLength={400}
                  onChange={(e) => setDishDescription(e.target.value)}
                  placeholder={suggestion?.dishDescription || W.notePlaceholder}
                  className={`w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-eve-gold focus:outline-none text-[0.9375rem] leading-relaxed resize-none field-sizing-content min-h-[4.75rem] max-h-60 ${
                    !dishDescription
                      ? 'text-eve-cream placeholder:text-eve-cream/55 placeholder:italic placeholder:font-serif'
                      : 'text-eve-cream'
                  }`}
                />
              </div>
            </div>

            {suggestion && !pack && (
              <p className="mt-3 text-mg-2xs text-eve-cream/55 italic font-serif">
                Eve suggested <span className="text-eve-gold">{suggestion.dishName}</span> based on {W.basis(suggestion.mode === 'from_reviews')}.
                {suggestion.alternatives?.length > 0 && (
                  <>
                    {' Or try: '}
                    {suggestion.alternatives.slice(0, 3).map((a, i) => (
                      <button
                        key={i}
                        onClick={() => { setDishName(a.dishName); setDishDescription(a.rationale); }}
                        className="hit-44 relative text-eve-cream/85 underline decoration-dotted underline-offset-2 hover:text-eve-rose ml-1"
                      >
                        {a.dishName}{i < Math.min(2, suggestion.alternatives.length - 1) ? ',' : ''}
                      </button>
                    ))}
                  </>
                )}
                <ReportContentButton
                  app="eve"
                  kind="suggestion"
                  variant="link"
                  label="Report"
                  className="ml-1 align-middle not-italic"
                  content={() => suggestionText(suggestion)}
                  contentKey={`${suggestion.dishName}|${suggestion.rationale}`}
                />
              </p>
            )}

            {error && (
              <div role="alert" className="mt-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-sm">
                {error}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                onClick={generate}
                disabled={!name.trim() || !city.trim() || generating}
                className={`inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-bold text-base transition-all border outline-none focus-visible:ring-2 focus-visible:ring-eve-gold focus-visible:ring-offset-2 focus-visible:ring-offset-eve-ink hover:scale-[1.02] active:scale-[0.98] ${
                  generating
                    ? 'bg-eve-ink-soft text-eve-gold cursor-wait border-eve-gold/30'
                    : 'bg-eve-ink-soft text-eve-gold border-eve-gold/25 hover:bg-mg-surface-2 hover:border-eve-gold/45 disabled:bg-eve-ink disabled:text-eve-cream/35 disabled:border-white/10 disabled:cursor-not-allowed shadow-lg shadow-eve-gold/15'
                }`}
              >
                {generating ? <Loader2 size={16} className="animate-spin" /> : isShop ? <ShoppingBag size={18} /> : <ChefHat size={18} />}
                {generating ? 'Eve is making your kit…' : pack ? W.regenerate : W.generate}
              </button>
              {generating && (
                <button
                  onClick={() => generateAbortRef.current?.abort()}
                  className="hit-44 relative inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-eve-cream/70 hover:text-eve-cream transition-colors"
                >
                  Cancel
                </button>
              )}
              {!generating && pack && (
                <button
                  onClick={pickDifferent}
                  disabled={suggesting}
                  aria-busy={suggesting || undefined}
                  className="hit-44 relative inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-eve-cream/70 hover:text-eve-cream transition-colors disabled:opacity-60 disabled:cursor-wait"
                  title={W.differentTitle}
                >
                  {suggesting ? <Loader2 size={12} className="animate-spin" /> : <Lightbulb size={12} />}
                  {W.different}
                </button>
              )}
              {/* Eve's index is for diners planning evenings: shops share their kit everywhere else. */}
              {pack && !isShop && (
                <button
                  onClick={publishToEve}
                  disabled={posted || publishing}
                  aria-busy={publishing || undefined}
                  className={`inline-flex items-center gap-2 px-5 py-3 rounded-full font-semibold text-sm border transition-all ${
                    posted
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-eve-rose/15 text-eve-rose border-eve-rose/40 hover:bg-eve-rose/25'
                  }`}
                >
                  {posted ? <CheckIcon size={14} /> : <SendIcon size={14} />}
                  {posted ? (postedTest ? 'Test mode: not published' : 'Featured on Eve this evening') : 'Publish to Eve diners'}
                </button>
              )}
            </div>

            {/* A kit whose pictures didn't all come back (Eve busy, a slow network): say so, never a silent gap. */}
            {pack && !generating && (() => {
              const missing = (pack.instagramPost.imageData ? 0 : 1) + pack.reel.scenes.filter((sc) => !sc.imageData).length;
              return missing > 0 ? (
                <p role="status" className="mt-3 text-xs text-eve-cream/75 italic font-serif">
                  {missing === 1 ? '1 picture' : `${missing} pictures`} didn’t come through this time. The words are all here; tap {W.regenerate} in a minute for the full kit.
                </p>
              ) : null;
            })()}

            {/* Real numbers from Eve's dining index (last 7 days). */}
            {evePulse && (
              <div className="mt-5 p-4 rounded-2xl border border-eve-rose/35 bg-gradient-to-br from-eve-rose/8 to-eve-gold/5 animate-fade-in">
                <p className="text-mg-2xs tracking-wide text-eve-rose italic font-serif mb-3 inline-flex items-center gap-1.5">
                  <TrendingUp size={12} />
                  On Eve this week
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="text-center">
                    <div className="font-serif text-3xl text-eve-cream">{evePulse.published}</div>
                    <div className="text-xs text-eve-cream/60 italic font-serif">{evePulse.published === 1 ? 'special featured' : 'specials featured'}</div>
                  </div>
                  <div className="text-center">
                    <div className="font-serif text-3xl text-eve-gold">{evePulse.picked}</div>
                    <div className="text-xs text-eve-cream/60 italic font-serif">{evePulse.picked === 1 ? 'evening Eve planned here' : 'evenings Eve planned here'}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {pack && (
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Instagram */}
            <section className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur overflow-hidden animate-fade-in-up">
              {/* Wraps to two rows on a phone (label, then its buttons) instead of squeezing each onto two lines. */}
              <header className="px-5 py-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-b border-white/5">
                <span className="whitespace-nowrap text-xs tracking-wide text-eve-gold/80 italic font-serif">Instagram post</span>
                <div className="flex items-center gap-1">
                  <ReportContentButton
                    app="eve"
                    kind="post"
                    className="-my-1.5"
                    label="Report this Instagram post"
                    content={() =>
                      `Instagram post for ${pack.dishName} (${name}, ${city})\nCaption: ${pack.instagramPost.caption}\nHashtags: ${pack.instagramPost.hashtags.map((h) => '#' + h).join(' ')}${pack.instagramPost.imageData ? `\nImage: ${W.picture}` : ''}`
                    }
                    contentKey={`post|${pack.dishName}|${pack.instagramPost.caption}`}
                  />
                  {!igConnected && igAvailable && (
                    <a
                      href={`/api/auth/instagram/start?brandId=${encodeURIComponent(brandId)}`}
                      className="hit-44 relative px-3 py-1 rounded-full bg-white/5 hover:bg-white/10 text-xs font-bold tracking-wide uppercase text-eve-cream/85 border border-white/15 hover:border-eve-gold/45 inline-flex items-center gap-1"
                      title="Connect Instagram for one-click publishing"
                    >
                      <LinkIcon size={12} />
                      Connect IG
                    </a>
                  )}
                  <button
                    onClick={igConnected ? publishToInstagramAPI : openInstagramShare}
                    disabled={igPublishing}
                    className="hit-44 relative px-3 py-1 rounded-full bg-gradient-to-r from-pink-500/20 to-purple-500/20 hover:from-pink-500/30 hover:to-purple-500/30 border border-pink-400/40 text-xs font-bold tracking-wide uppercase text-pink-300 inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                    title={igConnected ? 'Post directly to Instagram' : 'Copy + open Instagram'}
                  >
                    {igPublishing ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : copied === 'ig_published' ? (
                      <CheckIcon size={12} />
                    ) : copied === 'ig_share' ? (
                      <CheckIcon size={12} />
                    ) : (
                      <InstagramGlyph size={12} />
                    )}
                    {igPublishing
                      ? 'Posting…'
                      : copied === 'ig_published'
                        ? 'Posted to Instagram'
                        : copied === 'ig_share'
                          ? 'Copied & opening IG'
                          : igConnected
                            ? 'Post to IG'
                            : 'Copy & share'}
                  </button>
                  {pack.instagramPost.imageData && (
                    <button
                      onClick={() =>
                        downloadDataUrl(
                          `${pack.dishName.replace(/\s+/g, '-')}-ig.${imageExt(pack.instagramPost.imageMime)}`,
                          pack.instagramPost.imageMime || 'image/png',
                          pack.instagramPost.imageData!
                        )
                      }
                      aria-label="Download the picture"
                      title="Download the picture"
                      className="hit-44 relative px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-xs font-semibold tracking-wide uppercase text-eve-cream/70 inline-flex items-center gap-1"
                    >
                      <DownloadIcon size={12} />
                    </button>
                  )}
                  <button
                    onClick={() => copyToClipboard('ig', `${pack.instagramPost.caption}\n\n${pack.instagramPost.hashtags.map((h) => '#' + h).join(' ')}`)}
                    aria-label={copied === 'ig' ? 'Caption copied' : 'Copy the caption and hashtags'}
                    title="Copy the caption and hashtags"
                    className="hit-44 relative px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-xs font-semibold tracking-wide uppercase text-eve-cream/70 inline-flex items-center gap-1"
                  >
                    {copied === 'ig' ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                  </button>
                </div>
              </header>
              {pack.instagramPost.imageData && (
                <img
                  src={`data:${pack.instagramPost.imageMime || 'image/png'};base64,${pack.instagramPost.imageData}`}
                  alt={pack.dishName}
                  className="w-full aspect-square object-cover"
                />
              )}
              <div className="p-5">
                <p className="text-[0.875rem] leading-relaxed whitespace-pre-line text-eve-cream/90">
                  {pack.instagramPost.caption}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {pack.instagramPost.hashtags.map((h, i) => (
                    <span key={i} className="text-xs text-eve-rose/85">
                      #{h}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* Reel */}
            <section className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur overflow-hidden animate-fade-in-up">
              <header className="px-5 py-3 flex items-center justify-between border-b border-white/5">
                <span className="text-xs tracking-wide text-eve-gold/80 italic font-serif">15-sec Reel · 3 scenes + voiceover</span>
                <div className="flex items-center gap-1">
                <ReportContentButton
                  app="eve"
                  kind="reel"
                  className="-my-1.5"
                  label="Report this Reel"
                  content={() =>
                    `Reel for ${pack.dishName} (${name}, ${city})\n${pack.reel.scenes
                      .map((sc, i) => `Scene ${i + 1}: ${sc.description} / "${sc.voiceover}"${sc.imageData ? ' (AI image)' : ''}`)
                      .join('\n')}\nVoiceover: ${pack.reel.fullVoiceoverScript}`
                  }
                  contentKey={`reel|${pack.dishName}|${pack.reel.fullVoiceoverScript}`}
                />
                <button
                  onClick={() => copyToClipboard('reel', pack.reel.fullVoiceoverScript)}
                  className="hit-44 relative px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-xs font-semibold tracking-wide uppercase text-eve-cream/70 inline-flex items-center gap-1"
                >
                  {copied === 'reel' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} script
                </button>
                </div>
              </header>
              <div className="grid grid-cols-3 gap-px bg-white/5">
                {pack.reel.scenes.map((sc, i) => (
                  <div key={i} className="aspect-square bg-eve-ink/40 relative overflow-hidden">
                    {sc.imageData ? (
                      <img
                        src={`data:${sc.imageMime || 'image/png'};base64,${sc.imageData}`}
                        alt={sc.description}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-xs uppercase tracking-widest text-white/30">
                        scene {i + 1}
                      </div>
                    )}
                    <div className="absolute bottom-0 inset-x-0 p-2 bg-gradient-to-t from-eve-ink/95 to-transparent">
                      <p className="text-xs text-eve-cream/95 italic font-serif leading-tight">
                        "{sc.voiceover}"
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-5">
                <p className="text-mg-2xs text-eve-cream/70 leading-snug italic">
                  Full voiceover: "{pack.reel.fullVoiceoverScript}"
                </p>
                {reelAudio && (
                  <audio controls src={reelAudio} className="mt-3 w-full h-9 rounded-full" />
                )}
              </div>
            </section>

            {/* Menu Card */}
            <section className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur overflow-hidden animate-fade-in-up">
              <header className="px-5 py-3 flex items-center justify-between border-b border-white/5">
                <span className="text-xs tracking-wide text-eve-gold/80 italic font-serif">{W.card}</span>
                <div className="flex items-center gap-1">
                <ReportContentButton
                  app="eve"
                  kind="menu"
                  className="-my-1.5"
                  label={W.cardReport}
                  content={() =>
                    `${W.card} (${name}, ${city}): ${pack.menuCard.name}${pack.menuCard.suggestedPrice ? ` ${pack.menuCard.suggestedPrice}` : ''}\n${pack.menuCard.description}\nTags: ${pack.menuCard.allergenTags.join(', ')}`
                  }
                  contentKey={`menu|${pack.menuCard.name}|${pack.menuCard.description}`}
                />
                <button
                  onClick={() =>
                    downloadText(
                      `${pack.menuCard.name.replace(/\s+/g, '-')}-${W.cardFile}.txt`,
                      `${pack.menuCard.name} ${pack.menuCard.suggestedPrice ? `— ${pack.menuCard.suggestedPrice}` : ''}\n${pack.menuCard.description}\n\n${pack.menuCard.allergenTags.join(' · ')}`
                    )
                  }
                  className="hit-44 relative px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-xs font-semibold tracking-wide uppercase text-eve-cream/70 inline-flex items-center gap-1"
                >
                  <DownloadIcon size={12} /> txt
                </button>
                </div>
              </header>
              <div className="p-6">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="font-serif text-2xl text-eve-cream">{pack.menuCard.name}</h3>
                  {pack.menuCard.suggestedPrice && (
                    <span className="font-serif text-xl text-eve-gold">{pack.menuCard.suggestedPrice}</span>
                  )}
                </div>
                <p className="text-[0.875rem] text-eve-cream/85 leading-relaxed">{pack.menuCard.description}</p>
                {pack.menuCard.allergenTags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {pack.menuCard.allergenTags.map((tag, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-full text-xs tracking-wide uppercase text-eve-rose/90 border border-eve-rose/30 bg-eve-rose/5">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Email + SMS */}
            <section className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur overflow-hidden animate-fade-in-up">
              <header className="px-5 py-3 flex items-center justify-between border-b border-white/5">
                <span className="text-xs tracking-wide text-eve-gold/80 italic font-serif">Email + SMS</span>
                <div className="flex items-center gap-1">
                <ReportContentButton
                  app="eve"
                  kind="email"
                  className="-my-1.5"
                  label="Report this email and SMS"
                  content={() =>
                    `Email (${name}, ${city}) subject: ${pack.emailBlast.subject}\n${emailParagraphs(pack.emailBlast.bodyHtml).join('\n')}\nSMS: ${pack.smsBlast}`
                  }
                  contentKey={`email|${pack.emailBlast.subject}|${pack.smsBlast}`}
                />
                <button
                  onClick={() =>
                    copyToClipboard(
                      'email',
                      `Subject: ${pack.emailBlast.subject}\n\n${emailParagraphs(pack.emailBlast.bodyHtml).join('\n\n')}\n\n— SMS —\n${pack.smsBlast}`
                    )
                  }
                  className="hit-44 relative px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-xs font-semibold tracking-wide uppercase text-eve-cream/70 inline-flex items-center gap-1"
                >
                  {copied === 'email' ? <CheckIcon size={12} /> : <CopyIcon size={12} />} all
                </button>
                </div>
              </header>
              <div className="p-5 space-y-4">
                <div>
                  <p className="text-xs tracking-wide text-eve-cream/55 mb-1 italic font-serif">Email subject</p>
                  <p className="text-[0.9375rem] text-eve-cream font-medium">{pack.emailBlast.subject}</p>
                </div>
                <div>
                  <p className="text-xs tracking-wide text-eve-cream/55 mb-1 italic font-serif">Email body</p>
                  <div className="text-[0.8125rem] text-eve-cream/85 leading-relaxed prose-eve space-y-2">
                    {emailParagraphs(pack.emailBlast.bodyHtml).map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </div>
                <div className="pt-4 border-t border-white/10">
                  <p className="text-xs tracking-wide text-eve-cream/55 mb-1 italic font-serif">SMS blast</p>
                  <p className="text-[0.875rem] text-eve-cream/90 italic font-serif leading-snug">{pack.smsBlast}</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {pack && (
          <div className="mt-8 max-w-2xl mx-auto text-center text-mg-2xs tracking-wide uppercase text-eve-cream/60">
            <span className="inline-flex items-center gap-2">
              <RotateCcw size={11} />
              <span>{W.footer}</span>
            </span>
          </div>
        )}
      </main>

      <AppFooter>
        <p className="text-xs text-white/55 tracking-[0.3em] uppercase">{W.titleLabel}</p>
      </AppFooter>
    </div>
  );
}
