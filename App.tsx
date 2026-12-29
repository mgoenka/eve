import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DinerView } from './components/DinerView';
import { findCity, CITIES } from './data/cities';
import { RulesContext } from './components/RulesContext';
import { RulesOverlay, aiContentRuleSection, aiCreditsRuleSections, isNativeApp, lazyWithRetry, onAppShortcut, useBackButton, type RuleSection } from './ui-kit';
import { DataPage, EveSettings } from './components/AccountData';

// Secondary screens load on demand so the planner opens fast.
const RestaurantView = lazyWithRetry(() =>
  import('./components/RestaurantView').then((m) => ({ default: m.RestaurantView }))
);
const PricingPage = lazyWithRetry(() => import('./components/PricingPage').then((m) => ({ default: m.PricingPage })));
const CityLanding = lazyWithRetry(() => import('./components/CityLanding').then((m) => ({ default: m.CityLanding })));

const APP_RULES: RuleSection[] = [
  {
    title: 'Plan an evening',
    icon: '🌙',
    items: [
      'Pick a place (or tap the pin to use your location), a vibe, date, start time and how long the evening should run. Longer evenings get more stops.',
      'On a night that changes how evenings go (New Year’s Eve, New Year’s Day, Valentine’s Day, Halloween, Christmas Eve, Christmas Day, Diwali and Holi), the date says so and Eve plans for it: booking ahead and set menus, places that stay open, and on New Year’s Eve a spot to see in midnight when the evening runs that late.',
      'Set party size, budget per person, dietary needs and a cuisine if you have one, or just tell Eve what you want in your own words.',
      'The budget is in your own money: Eve starts with your device’s currency (₹ in India, $ in the US); tap the sign next to the budget to pick another. A shared or saved evening keeps the money it was planned in.',
      'Tap Plan my evening. Surprise me keeps what you filled in and lets Eve pick the rest. The sample chips fill the form for you.',
      'Hide the details if you would rather just talk to Eve.',
    ],
  },
  {
    title: 'Talk to Eve',
    icon: '🎙️',
    // No speech recognition inside the Android app: Eve speaks, you type.
    items: isNativeApp()
      ? [
          'Tap the gold mic button at the top right to turn on Eve’s voice. Type what kind of evening you want; she asks for anything she still needs.',
          'Tap the speaker to mute her.',
        ]
      : [
          'Tap the gold mic button at the top right to turn on Eve’s voice and the mic. Tell Eve what kind of evening you want; she asks for anything she still needs.',
          'Talk over her any time to cut in. Tap the speaker to mute her and turn the mic off.',
        ],
  },
  {
    title: 'Your evening',
    icon: '✨',
    items: [
      'Each stop shows its arrival time, what to order or do, walking time (tap it for walking directions from the stop before), a map link and OpenTable, Resy and Tock links where the venue takes bookings (OpenTable opens on that stop’s own day and arrival time, for your party). Arrival times add up: each stop starts when the one before ends plus the walk, and the line under the title says when the evening ends ("until 11:10 PM").',
      'Tap Show picture on a card to paint its scene. When pictures cost you nothing, Eve paints the first stop’s scene on her own.',
      'With her voice on, Eve writes a short story around the stops and walks you through the evening stop by stop, every stop of it (turn her voice on later and she writes it then; with her voice off, an evening reopened from a link gets a story only when it can’t spend Sparks you didn’t choose to spend). You can stop the walkthrough, or play her narration when she has recorded one.',
      'Ask for changes in the chat ("swap dessert for live music") or tap a tweak chip: More upscale, More casual, Earlier, Vegan only or Cheaper.',
      'A tweak chip adjusts the evening you have, it never starts over: the same number of stops in the same order, in the same area and vibe. Eve keeps the stops that already fit and swaps the rest for nearby places of the same kind. Earlier moves the whole evening an hour earlier with the same places, using no Sparks and working offline (never before 3 PM; the start time on the form moves too). Cheaper also halves the budget per person on the form, and Vegan only adds vegan to the dietary needs.',
      'After any change, stops Eve kept keep their pictures, and her story and narration are rewritten for the new evening.',
      'Plans changed? Tap the date under the title (next to the clock) to move the evening to another day or start time: the same stops, every one moved by the same amount, using no Sparks and working offline, with Undo. An evening that is over opens on today, so you can do it again.',
      'Not keen on one place? Tap the shuffle button (the crossed arrows) next to its Maps link and Eve finds a different real place of the same kind nearby for that stop only. Every other stop stays exactly as it is, pictures too, and the times follow. It is a change to the plan, so it uses Sparks like a tweak chip; if she can’t find a better one, nothing changes.',
      'Not going to one of the stops? Tap the trash button next to its Maps link to take it out: it costs nothing and works offline. The stops before it keep their times and the ones after it move up; Undo puts it back. An evening keeps at least two stops.',
      'Want dessert before drinks? Tap the swap button (the up-and-down arrows) next to a stop’s Maps link to trade it with the stop after it: no Sparks, works offline, with Undo. The evening starts when it did and every time moves to fit; her narration goes and her story is rewritten once you stop swapping.',
      'Planning the same evening twice in a row gets you a fresh set of ideas.',
      'Share (the share icon) sends a link with the whole plan (on a computer it copies the plan and the link together), so friends see the same evening; the message gives the date, when the evening ends and each stop with its time, so a group chat can read the plan without opening it. The link never carries what you typed in the request box. A friend who opens it can tap Plan your own evening to start fresh. The pencil (on a phone: ⋯, then Edit plan) takes you back to the form.',
      'Add to calendar (the calendar icon) saves the evening as a calendar file: one event per stop at its arrival time, on the evening’s date (today if it has none). It is made on your device; nothing is sent.',
      'On the evening itself, a line under the date tells you where you should be: "Starts in 45 min", "Now: …" with the next stop’s time, or "Next: … in 10 min". Tap it to jump to that stop; Maps next to it gives walking directions to the stop you’re heading to (from the stop you’re at). Running late? Tap +15 min: what’s still ahead moves 15 minutes later (before the first stop the whole evening starts later; at a stop you stay longer), no Sparks, works offline, with Undo. It uses your device’s clock; nothing is sent. A reopened evening keeps its own date (after midnight it is still that night).',
      'Your last six evenings are saved on this device under Your recent evenings. Tap one to reopen it (pictures already painted on this device come back without a new painting), the star to keep it (kept evenings, up to six, stay on the list however many new ones you plan), or its trash button to remove it. Evenings still to come are listed first, soonest first, with their day and start time; on the night itself the line says "Starts in 45 min" or which stop you should be at.',
    ],
  },
  {
    title: 'Paintings and limits',
    icon: '🎨',
    items: [
      'Eve paints up to 40 pictures an hour for each visitor, and shows how many are left under Plan my evening. Cards she has already painted don’t count again.',
      'If a picture fails or the hour’s paintings run out, the plan still works: the card says why (busy, no connection, or the hour’s paintings used up). Tap Repaint on a card to try again. A content pack whose pictures didn’t all come through says how many are missing.',
      ...(isNativeApp() ? ['Out of Sparks, a card shows Get Sparks to see pictures instead of its picture; the plan itself stays.'] : []),
      'If Eve can’t finish a plan, you get a clear message and a Try again button (the circular arrow). Trying again within a few minutes is the same request: if Eve had in fact finished it, you get that plan, counted once. When lots of people are planning at once, Eve says so and tries once more on her own a few seconds later.',
    ],
  },
  // Android app only (empty on the website): prepaid AI credits for every AI feature.
  ...aiCreditsRuleSections(),
  ...(isNativeApp()
    ? [
        {
          title: 'What Eve costs in credits',
          icon: '🧾',
          items: [
            'Each painted picture costs about 40 credits (a stop card about 45). Cards and portraits she has already painted cost no credits again.',
            'The plan itself costs about 35 to 50 credits (she checks the venues are real with up to 3 Google searches, each billed); a change to the plan the same; her lines, story and other replies about 2 to 5 each; her voice about 1 to 3 per line and about 12 for the full narration.',
            'A plan with its first painted stop is usually about 100 credits; each extra Show picture about 45. A restaurant content pack (4 pictures) is about 170.',
            'If you run out mid-plan, the plan still shows: get more credits, then tap Show picture or Repaint on a card.',
          ],
        },
      ]
    : []),
  {
    title: 'For restaurants',
    icon: '🍽️',
    items: [
      'Tap the shop icon. Enter your restaurant and city; cuisine, voice and signature dishes are optional.',
      'Eve suggests tonight’s special from what you tell her and what she already knows of the restaurant’s reviews and of food trends. She doesn’t look anything up live, so a new or little-known place gets a trend-based idea. Different dish asks for another idea.',
      'Generate tonight’s look makes an Instagram post, a 3-scene Reel storyboard with voiceover, a menu card, an email and an SMS. It uses 4 of the hour’s paintings. Tap Cancel to stop while Eve is making it.',
      'Publish to Eve diners features your special to people planning evenings nearby, up to 3 specials a day. Links are removed from captions. Eve only picks a posted special as an evening’s dinner when it was published from the device that connected the restaurant’s Instagram. After you publish, Eve shows how many specials you featured this week and how many evenings she planned at your restaurant.',
    ],
  },
  {
    title: 'For shops',
    icon: '🛍️',
    items: [
      'Settings (the gear) → Shops → Open the Shops studio. It works like the restaurant page, for sarees, clothes or anything else a shop sells. Enter your shop and city; what you sell, your voice and what you’re known for are optional.',
      'Eve suggests a product to feature today from what she already knows of your shop and from the season, weddings and festivals coming up. Different product asks for another idea. Or type your own product and its details.',
      'Generate today’s look makes an Instagram post, a 3-scene Reel storyboard with voiceover, a price card (with a typical price in your currency and product tags), an email and an SMS. It uses 4 of the hour’s paintings. Eve never adds offers or certifications you didn’t mention.',
      'The shop profile is kept on this device, apart from your restaurant profile. Shop kits aren’t published to Eve diners; share them on Instagram or anywhere else.',
    ],
  },
  aiContentRuleSection(
    'evening plans, Eve’s lines and replies, stop pictures and restaurant and shop content packs',
    'on each stop card, next to what Eve says, under the plan title and on each content card'
  ),
  {
    title: 'Your data',
    icon: '🔒',
    items: [
      'There is no sign-in. Recent evenings and your restaurant and shop profiles are kept on this device and backed up to the cloud under a private key (the cloud button at the top of the planner, or ⋯ then Sync on a phone; you can turn it off there). Pictures stay on this device.',
      'New phone or the website? On the old device tap the cloud, then Get a link code, and enter the code (or scan the QR) on the new one. Lost the phone? Restore with your recovery key from the same screen. Export to file and Import from file work without the cloud.',
      'Unlink this device (same screen, once it has backed up) stops sharing with your other devices: this one keeps its own copy of your evenings under a new recovery key, and the others keep theirs. Link again any time with a new code.',
      'Specials you publish to Eve diners, and an Instagram connection, are stored on Eve’s server and linked to this device.',
      'Settings (the gear) → Delete my account and data removes all of it, the cloud backup too, and resets Eve on this device.',
      'With Settings → Use this device’s AI on, phones and browsers with their own AI write Eve’s lines, story, narration, replies and restaurant and shop copy on the device, with no Sparks used. Plans, pictures, the menu or price card and her voice still use Eve’s server.',
    ],
  },
  {
    title: 'Keys',
    icon: '⌨️',
    items: ['Press ? to open this guide and Esc to close it.'],
  },
];

// The web page title on the planner (matches index.html; city pages use their own).
const HOME_TITLE = 'Mohit\u2019s Eve \u2014 Plan a Night Out';

type Route =
  | { kind: 'diner' }
  | { kind: 'restaurant' }
  | { kind: 'shop' }
  | { kind: 'pricing' }
  | { kind: 'data' }
  | { kind: 'city'; slug: string };

const CITY_SLUGS = new Set(CITIES.map((c) => c.slug));

// Screens swap the address in place (no history entries of their own): Back is useBackButton's, which keeps one
// entry on top while a screen other than the planner shows. This says whether that entry is the current one.
const hasBackEntry = () => !!(window.history.state as { mgBack?: unknown } | null)?.mgBack;


function getRoute(): Route {
  if (typeof window === 'undefined') return { kind: 'diner' };
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path.startsWith('/restaurant')) return { kind: 'restaurant' };
  if (path === '/shop' || path === '/shops') return { kind: 'shop' };
  if (path === '/pricing') return { kind: 'pricing' };
  if (path === '/delete-data') return { kind: 'data' };
  const slug = path.replace(/^\//, '');
  if (CITY_SLUGS.has(slug)) return { kind: 'city', slug };
  return { kind: 'diner' };
}

function ScreenFallback() {
  return (
    <div className="min-h-dvh flex items-center justify-center" role="status" aria-label="Loading">
      <div className="w-10 h-10 rounded-full border-2 border-eve-gold/25 border-t-eve-gold animate-spin" />
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(getRoute());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const openRules = useCallback(() => setRulesOpen(true), []);
  const closeRules = useCallback(() => setRulesOpen(false), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const rulesCtx = useMemo(() => ({ open: openRules, openSettings }), [openRules, openSettings]);
  const [planSignal, setPlanSignal] = useState(0);

  // "Plan tonight" launcher shortcut (Android app): the planner form, focused, from any screen.
  useEffect(
    () =>
      onAppShortcut((id) => {
        if (id !== 'plan') return;
        setRulesOpen(false);
        setSettingsOpen(false);
        if (getRoute().kind !== 'diner') showPlannerRef.current();
        setPlanSignal((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    const onPop = () => setRoute(getRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // "?" opens the guide (not while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      setRulesOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (route.kind === 'restaurant') document.title = 'Eve · For Restaurants';
    else if (route.kind === 'shop') document.title = 'Eve · For Shops';
    else if (route.kind === 'pricing') document.title = 'Eve · Pricing';
    else if (route.kind === 'data') document.title = 'Eve · Delete my account and data';
    else if (route.kind === 'city') {
      const c = findCity(route.slug);
      document.title = c?.title || HOME_TITLE;
    } else document.title = HOME_TITLE;
  }, [route]);

  // The planner at this address. With Back's entry on top (another screen shows), that entry comes off first and
  // Back's goHome finishes the move, so the address of the entry left behind is the planner's.
  const plannerUrl = useRef<string | null>(null);
  const showPlanner = (url = '/') => {
    if (hasBackEntry()) {
      plannerUrl.current = url;
      window.history.back();
      return;
    }
    plannerUrl.current = null;
    window.history.replaceState(window.history.state, '', url);
    setRoute({ kind: 'diner' });
  };
  const navigate = (kind: 'diner' | 'restaurant' | 'shop' | 'pricing') => {
    if (kind === 'diner') return showPlanner();
    window.history.replaceState(window.history.state, '', `/${kind}`);
    setRoute({ kind });
  };

  const showPlannerRef = useRef(showPlanner);
  showPlannerRef.current = showPlanner;

  // Back: closes the open sheet first, then any other screen (restaurants, pricing, a city page) goes to the planner,
  // and on the planner it leaves. The planner keeps its form and evening (saved on this device).
  useBackButton({ atHome: route.kind === 'diner', goHome: () => showPlanner(plannerUrl.current ?? '/') });

  let screen;
  const city = route.kind === 'city' ? findCity(route.slug) : undefined;
  if (route.kind === 'restaurant' || route.kind === 'shop') {
    // Keyed by kind: the restaurant and the shop each start from their own saved profile.
    screen = <RestaurantView key={route.kind} kind={route.kind} onSwitchToDiner={() => navigate('diner')} />;
  } else if (route.kind === 'pricing') {
    screen = <PricingPage onBack={() => navigate('diner')} />;
  } else if (route.kind === 'data') {
    screen = <DataPage onBack={() => navigate('diner')} />;
  } else if (city) {
    screen = (
      <CityLanding
        city={city}
        onPlanInCity={() => {
          // Pass the city as URL state so the diner planner pre-fills it.
          const initial = btoa(encodeURIComponent(JSON.stringify({ city: city.fullName, vibe: 'date_night' })));
          showPlanner(`/?plan=${initial}`);
        }}
      />
    );
  } else {
    screen = <DinerView onSwitchToRestaurant={() => navigate('restaurant')} planSignal={planSignal} />;
  }

  return (
    <RulesContext.Provider value={rulesCtx}>
      <div className="site-bg min-h-dvh relative">
        <Suspense fallback={<ScreenFallback />}>{screen}</Suspense>
      </div>
      {rulesOpen && <RulesOverlay appName="Eve" subtitle="How Eve works" sections={APP_RULES} onClose={closeRules} />}
      <EveSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        inShops={route.kind === 'shop'}
        onOpenShops={(shops) => {
          setSettingsOpen(false);
          navigate(shops ? 'shop' : 'restaurant');
        }}
      />
    </RulesContext.Provider>
  );
}
