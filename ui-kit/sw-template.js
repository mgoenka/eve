/* generated from app-platform/ui-kit — edit there and re-sync. */
/*
 * Reference service worker for Mohit's apps.
 *  - Precaches the app shell (list injected at build time by ui-kit/vite-plugin-mg.mjs).
 *  - Navigations: network-first, but if the network has not answered within 800 ms (a Cloud Run cold start, a
 *    slow phone network) the cached index.html is served at once and the network answer still refreshes the
 *    cache in the background. A deploy is picked up immediately on a quick network; the app opens offline.
 *    Navigations to the app shell ('/', '/index.html' and extensionless SPA routes) get this treatment, but only a
 *    plain '/' or '/index.html' visit refreshes the cached shell (another route may carry its own title and canonical,
 *    such as Eve's city pages); a separate page such as /pitch.html is network-first under its own URL.
 *    A 5xx answer counts as no answer when a shell is cached (the cached app opens, not the error page).
 *    A navigation with a query string (a shared ?join= / ?t= link, whose page the server gives that link's title and
 *    preview tags) is served as usual but never stored as the shell, so later visits don't open with its title.
 *  - The stale-while-revalidate cache is trimmed to the newest MAX_RUNTIME_ENTRIES files (every distinct URL, query
 *    strings included, was kept until the next deploy).
 *  - Same-origin GET assets: hashed /assets/* cache-first (immutable), everything else stale-while-revalidate.
 *  - NEVER cached: non-GET, cross-origin, /api, /socket.io, auth/login/oauth/session paths, requests with
 *    credentials headers, Range requests, and responses that are not plain 200 OK or say no-store/private.
 *  - A POST share_target (another app shared into this one): the server answers it when it can; offline, the worker
 *    answers itself with a 303 to the home screen with the shared fields in the fragment (`/#title=…&text=…&url=…`,
 *    the manifest's own field names), which never reaches a server. Nothing is stored.
 *  - Navigation preload is on: the page request starts while the worker boots (see fromNetwork).
 *  - A new version's install reuses the hashed /assets/* files the old version already stored (see precacheOne), so a
 *    deploy downloads only the files that changed.
 *  - Old versioned caches are deleted on activate; the page activates a waiting worker with
 *    postMessage({ type: 'SKIP_WAITING' }) (kit's registerServiceWorker does this from the update toast).
 */
const CACHE_VERSION = '__MG_VERSION__';
const CACHE_PREFIX = 'mg-';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const PRECACHE = [/* __MG_PRECACHE__ */ '/', '/index.html'];
const SHELL_URL = '/index.html';
const NAV_TIMEOUT_MS = 800;
const MAX_RUNTIME_ENTRIES = 300;
// The manifest's POST share_target {action, fields} (injected at build time by vite-plugin-mg.mjs), or null.
const SHARE_TARGET = /* __MG_SHARE_TARGET__ */ null;

// Paths that must always go to the network and never be stored.
const NEVER_CACHE = [
  /^\/api(\/|$)/i,
  /^\/socket\.io(\/|$)/i,
  /^\/(auth|oauth|login|logout|signin|signout|session|callback|admin)(\/|$)/i,
  /^\/__/,
  /^\/sw\.js$/,
];

/**
 * One precache entry. Hashed build files (/assets/name-hash.ext) never change under the same name, so the copy an
 * older version of the app already stored is reused: a deploy downloads only what changed (the page, the app's own
 * chunks), not the fonts, React and every unchanged chunk again. Everything else comes fresh from the network.
 */
async function precacheOne(cache, url) {
  if (url.startsWith('/assets/')) {
    const kept = await caches.match(url);
    if (kept) return cache.put(url, kept);
  }
  return cache.add(new Request(url, { cache: 'reload' }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // add one by one so a single missing file doesn't break the install
      Promise.allSettled(PRECACHE.map((url) => precacheOne(cache, url))),
    ),
  );
  // First install: no old worker to replace, so activate right away. Updates wait for SKIP_WAITING.
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Navigation preload: the page request starts while the worker is still waking up (a phone can take a few
      // hundred ms to start it), instead of after. The navigation handlers below use event.preloadResponse.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function cacheable(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  const cc = (response.headers.get('Cache-Control') || '').toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) return false;
  if (response.headers.has('Set-Cookie')) return false;
  return true;
}

let putsSinceTrim = 0;
async function put(request, response, trim) {
  if (!cacheable(response)) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response);
  if (trim && ++putsSinceTrim >= 20) {
    putsSinceTrim = 0;
    await trimRuntime(cache);
  }
}

/** Drops the oldest runtime entries (keys() is in insertion order) beyond MAX_RUNTIME_ENTRIES; precached files stay. */
async function trimRuntime(cache) {
  const keep = new Set(PRECACHE.map((u) => new URL(u, self.location.origin).href));
  const runtime = (await cache.keys()).filter((r) => !keep.has(r.url) && !new URL(r.url).pathname.startsWith('/assets/'));
  const extra = runtime.length - MAX_RUNTIME_ENTRIES;
  for (let i = 0; i < extra; i++) await cache.delete(runtime[i]);
}

async function networkFirstNavigation(event, request) {
  // Only a plain '/' (or /index.html) visit is stored as the shell. Other extensionless routes may be pages the server
  // gives their own title, description and canonical (Eve's city pages, /restaurant): stored as the shell, every slow
  // or offline visit to any route opened with that page's title and canonical. Each deploy precaches the shell anyway.
  const u = new URL(request.url);
  const storeShell = !u.search && (u.pathname === '/' || u.pathname === SHELL_URL);
  const network = fromNetwork(event, request).then((response) => {
    if (storeShell && cacheable(response)) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then((c) => c.put(SHELL_URL, copy)).catch(() => {});
    }
    return response;
  });
  network.catch(() => {}); // a failure after the cached page was served is not an error
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(resolve, NAV_TIMEOUT_MS); });
  const first = await Promise.race([network.then((r) => ({ r }), (e) => ({ e })), slow.then(() => null)]);
  clearTimeout(timer);
  // A server error (a 502/503 while Cloud Run starts or is out of instances) is no better than no network: the
  // cached app opens instead of the error page. Other answers (404 included) are the server's to give.
  if (first && 'r' in first && first.r.status < 500) return first.r;
  const cached = (await caches.match(SHELL_URL)) || (await caches.match('/'));
  if (cached) {
    if (!first) event.waitUntil(network.catch(() => {})); // slow: keep refreshing the cache after answering
    return cached;
  }
  if (first && 'r' in first) return first.r; // nothing cached: the server's own error page
  // Nothing cached yet (first visit): wait for the network, however slow.
  return network;
}

// The SPA shell answers '/', '/index.html' and every extensionless route; '/x.html' etc. are separate documents.
function isShellPath(pathname) {
  return pathname === '/' || pathname === SHELL_URL || !/\.[a-z0-9]+$/i.test(pathname);
}

/** The navigation preload answer when there is one (see activate), else a normal fetch. */
function fromNetwork(event, request) {
  const preload = event.preloadResponse;
  return preload ? Promise.resolve(preload).then((r) => r || fetch(request)) : fetch(request);
}

async function networkFirstPage(event, request) {
  try {
    const response = await fromNetwork(event, request);
    put(request, response.clone()).catch(() => {});
    return response;
  } catch (err) {
    return (await caches.match(request)) || Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  put(request, response.clone()).catch(() => {});
  return response;
}

async function staleWhileRevalidate(event, request) {
  const cached = await caches.match(request);
  const network = fetch(request)
    .then((response) => {
      put(request, response.clone(), true).catch(() => {});
      return response;
    })
    .catch(() => undefined);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const response = await network;
  return response || Response.error();
}

/** Shared into the app: the server's answer when it is reachable, else the same landing made here (offline). */
async function shareTarget(request) {
  const copy = request.clone();
  try {
    return await fetch(request);
  } catch (err) {
    const params = new URLSearchParams();
    try {
      const form = await copy.formData();
      for (const f of SHARE_TARGET.fields) {
        const v = form.get(f);
        if (typeof v === 'string' && v) params.set(f, v.slice(0, 4000));
      }
    } catch (e) {
      // an unreadable body opens the home screen as is
    }
    const q = params.toString();
    return Response.redirect(new URL(q ? '/#' + q : '/', self.location.origin).href, 303);
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method === 'POST' && SHARE_TARGET) {
    const u = new URL(request.url);
    if (u.origin === self.location.origin && u.pathname === SHARE_TARGET.action) event.respondWith(shareTarget(request));
    return;
  }
  if (request.method !== 'GET') return; // non-GET: straight to network, never cached
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // cross-origin: browser default
  const navigate = request.mode === 'navigate';
  if (NEVER_CACHE.some((re) => re.test(url.pathname)) || request.headers.has('Authorization') || request.headers.has('Range') || request.cache === 'no-store') {
    // Straight to the network. A navigation answers with its preload (already on its way): without respondWith the
    // browser would drop it and ask the server a second time.
    if (navigate) event.respondWith(fromNetwork(event, request));
    return;
  }

  if (navigate) {
    event.respondWith(isShellPath(url.pathname) ? networkFirstNavigation(event, request) : networkFirstPage(event, request));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(event, request));
});
