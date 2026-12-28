/* generated from app-platform/ui-kit — edit there and re-sync. */
// @ts-check
/**
 * Vite plugin for the kit (plain JS so app tsconfigs don't need @types/node):
 *   - preloads the kit's two main woff2 fonts in the built index.html (hashed URLs)
 *   - writes dist/sw.js from ui-kit/sw-template.js (or your own swSrc) with the precache list + version injected
 *   - adds ui-kit/boot.js as /mg-boot.js (a start-up error before the app mounts shows Reload / Reset instead of the
 *     splash forever; boot: { resetKeys, keepKeys } as the ErrorBoundary's; boot: false turns it off),
 *   - adds ui-kit/pulse.js as /mg-pulse.js (anonymous usage counts, see server-kit/pulse); pulse: false turns it off,
 *     pulse: { endpoint } sends beacons elsewhere (apps without a /api/pulse route of their own)
 *
 *   // vite.config.ts
 *   import { mgKit } from './ui-kit/vite-plugin-mg.mjs';    // or './src/ui-kit/…', './client/src/ui-kit/…'
 *   plugins: [react(), tailwindcss(), mgKit()]
 *
 * Without Vite: `node ui-kit/vite-plugin-mg.mjs dist [swSrc]` injects the precache list after any build.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants } from 'node:zlib';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SW = join(HERE, 'sw-template.js');
const DEFAULT_INCLUDE = /\.(html|js|mjs|css|woff2|svg|png|webp|avif|jpg|jpeg|ico|json|webmanifest|txt)$/i;
const DEFAULT_EXCLUDE = [/\.map$/i, /(^|\/)sw\.js$/i, /(^|\/)og\.(png|jpg)$/i, /(^|\/)screenshots?\//i, /(^|\/)\.well-known\//i, /(^|\/)robots\.txt$/i, /(^|\/)sitemap/i];
// Left out of the precache unless index.html itself loads them (round 10: ~60–75 KB less on every first visit and
// every deploy): the italic font (only some screens use italics; the browser fetches it then and the worker keeps it)
// and the home-screen / install icons that the browser fetches itself (512, maskable, Apple touch).
const UNUSED_BY_PAGE = [/(^|\/)dm-sans-latin-wght-italic-[\w-]+\.woff2$/i, /(^|\/)apple-touch-icon[\w.-]*\.png$/i, /maskable[\w.-]*\.png$/i, /(^|\/)icon-512\.png$/i];
const MAX_FILE_BYTES = 1.5 * 1024 * 1024;
// Lazy JS chunks (not referenced by index.html) bigger than this are left out of the precache: most visits never
// load them (PDF export, share video, QR scanner…), and the service worker caches them on first use anyway.
const LAZY_MAX_BYTES = 100 * 1024;

// Kit modules that do something when loaded (DPad navigation, the TV class, settings on <html>, the install prompt
// caught early, the native shell's listeners, the AI test header): never dropped. (utils/localAi.ts acts on load
// too, but only re-probes an engine something already asked for, so an app that never uses it loses nothing.)
const KIT_SIDE_EFFECTS = /[\\/]ui-kit[\\/](utils[\\/](nativeShell|settingsStore|native|testMode)|hooks[\\/]useInstallPrompt)\.tsx?$/;
/** A kit .ts/.tsx module (or the vendored QR encoder) that only defines things (dropped when none of its exports is used). @param {string} id */
export function isPureKitModule(id) {
  const file = id.split('?')[0] ?? '';
  // vendor/uqr.js too: its classes have static fields, which a bundler counts as side effects (r10i).
  return /[\\/]ui-kit[\\/](.+\.tsx?|vendor[\\/]uqr\.js)$/.test(file) && !/[\\/]node_modules[\\/]/.test(file) && !KIT_SIDE_EFFECTS.test(file);
}

function walk(dir) {
  /** @type {string[]} */
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/**
 * Inject the precache list + a content-hash version into the service worker and write it to outDir.
 * @param {string} outDir
 * @param {{ swSrc?: string, swDest?: string, include?: RegExp, exclude?: RegExp[], extra?: string[], base?: string, lazyMaxBytes?: number }} [opts]
 */
export function injectPrecache(outDir, opts = {}) {
  const swSrc = opts.swSrc ? resolve(opts.swSrc) : DEFAULT_SW;
  const swDest = opts.swDest ?? 'sw.js';
  const include = opts.include ?? DEFAULT_INCLUDE;
  const exclude = [...DEFAULT_EXCLUDE, ...(opts.exclude ?? [])];
  const base = (opts.base ?? '/').replace(/\/?$/, '/');
  const lazyMax = opts.lazyMaxBytes ?? LAZY_MAX_BYTES;
  // What the first paint needs (entry script, modulepreloads, CSS): always precached, whatever its size.
  const indexPath = join(outDir, 'index.html');
  const html = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '';
  /** @type {Set<string>} */
  const entry = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const href = (m[1] ?? '').split(/[?#]/)[0] ?? '';
    const u = href.startsWith(base) ? href.slice(base.length) : href.replace(/^\.?\//, '');
    if (u) entry.add(u);
  }
  const hash = createHash('sha256');
  /** @type {string[]} */
  const urls = [];
  for (const file of walk(outDir).sort()) {
    const rel = relative(outDir, file).split(sep).join('/');
    // Excludes match the path with or without its leading slash: apps write both (/\/heroes\// matched nothing
    // against 'heroes/a.jpg', so TechEx phones precached 2.9 MB of slide photos; round 10).
    if (!include.test(rel) || exclude.some((re) => re.test(rel) || re.test('/' + rel))) continue;
    const size = statSync(file).size;
    if (size > MAX_FILE_BYTES) continue;
    if (/\.m?js$/i.test(rel) && size > lazyMax && !entry.has(rel)) continue;
    if (!entry.has(rel) && UNUSED_BY_PAGE.some((re) => re.test(rel))) continue;
    urls.push(base + rel);
    hash.update(rel + ':' + size + ';');
    if (!rel.startsWith('assets/')) hash.update(readFileSync(file)); // un-hashed files: hash content
  }
  if (!urls.includes(base)) urls.unshift(base);
  for (const e of opts.extra ?? []) if (!urls.includes(e)) urls.push(e);
  const version = hash.digest('hex').slice(0, 12);
  let sw = readFileSync(swSrc, 'utf8');
  sw = sw.replace(/\[\/\* __MG_PRECACHE__ \*\/[^\]]*\]/, JSON.stringify(urls));
  sw = sw.replace(/__MG_VERSION__/g, version);
  sw = sw.replace(/\/\* __MG_SHARE_TARGET__ \*\/ null/, JSON.stringify(shareTargetOf(outDir, html, base)));
  writeFileSync(join(outDir, swDest), sw);
  return { version, count: urls.length };
}

/**
 * The manifest's POST share_target (action path + form field names), for the service worker to answer offline; null
 * when the app has none (a GET share target needs nothing: it is an ordinary navigation).
 * @param {string} outDir @param {string} html @param {string} base
 * @returns {{ action: string, fields: string[] } | null}
 */
export function shareTargetOf(outDir, html, base = '/') {
  try {
    const link = html.match(/<link\b[^>]*\brel=["']manifest["'][^>]*>/i);
    const href = link && link[0].match(/href=(?:"([^"]+)"|'([^']+)')/i);
    const rel = href ? (href[1] ?? href[2] ?? '').split(/[?#]/)[0] ?? '' : '';
    if (!rel || /^[a-z]+:|^\/\//i.test(rel)) return null;
    const file = join(outDir, rel.startsWith(base) ? rel.slice(base.length) : rel.replace(/^\.?\//, ''));
    if (!existsSync(file)) return null;
    const st = JSON.parse(readFileSync(file, 'utf8')).share_target;
    if (!st || String(st.method || 'GET').toUpperCase() !== 'POST' || typeof st.action !== 'string') return null;
    const action = new URL(st.action, 'https://app.invalid' + base).pathname;
    const p = st.params && typeof st.params === 'object' ? st.params : {};
    const fields = ['title', 'text', 'url'].map((k) => p[k]).filter((f) => typeof f === 'string' && /^[\w-]{1,40}$/.test(f));
    return fields.length ? { action, fields } : null;
  } catch {
    return null;
  }
}

/** @param {string} html @param {string} re */
function metaContent(html, re) {
  const m = html.match(new RegExp(`<meta\\b[^>]*\\b(?:name|property)=["']${re}["'][^>]*>`, 'i'));
  const c = m && m[0].match(/content=(?:"([^"]*)"|'([^']*)')/i);
  return c ? decodeEntities(c[1] ?? c[2] ?? '') : '';
}
/** @param {string} s */
function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
/** @param {string} s */
const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/**
 * The loading splash React replaces on mount: the app icon with a soft gold glow, the two-line "Mohit's / Name"
 * title and a thin gold bar; the description is there for search engines and screen readers only. Hidden for the first 0.5 s, so a fast load never shows it.
 * Returns '' when index.html has no title.
 * @param {string} html
 */
export function bootSplash(html) {
  const title = metaContent(html, 'og:title') || decodeEntities((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
  const name = title.split(/\s[—–|-]\s/)[0].trim() || title;
  if (!name) return '';
  const desc = metaContent(html, 'description') || metaContent(html, 'og:description');
  const links = html.match(/<link\b[^>]*\brel=["'](?:icon|shortcut icon)["'][^>]*>/gi) || [];
  const svg = links.find((l) => /\.svg\b|image\/svg/i.test(l)) || links[0] || '';
  const href = (svg.match(/href=(?:"([^"]+)"|'([^']+)')/i) || [])[1] || '/favicon.svg';
  const m = name.match(/^(Mohit[’']s)\s+(.+)$/);
  const heading = m
    ? '<span class="mgb-1">' + escHtml(m[1]) + '</span> <span class="mgb-2">' + escHtml(m[2]) + '</span>'
    : '<span class="mgb-2">' + escHtml(name) + '</span>';
  return (
    '<div id="mg-boot">' +
    '<style>#mg-boot{min-height:100vh;min-height:100dvh;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;' +
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#8a8f9c;background:radial-gradient(ellipse at 50% 42%,rgba(245,197,66,.13) 0%,rgba(245,197,66,.04) 35%,transparent 70%);' +
    'animation:mgb-in .35s ease-out .5s both}' +
    '#mg-boot img{width:112px;height:112px;border-radius:26px;box-shadow:0 0 0 1px rgba(245,197,66,.28),0 16px 48px rgba(0,0,0,.6),0 0 40px rgba(245,197,66,.18)}' +
    '#mg-boot h1{margin:6px 0 0;display:flex;flex-direction:column;align-items:center;gap:4px;font-weight:700;line-height:1.1}' +
    '#mg-boot .mgb-1{color:#f5c542;font-size:30px;text-shadow:0 0 20px rgba(245,197,66,.25)}#mg-boot .mgb-2{color:#fafaf9;font-size:26px}' +
    '#mg-boot .mgb-bar{width:120px;height:3px;border-radius:3px;overflow:hidden;background:rgba(245,197,66,.15)}' +
    '#mg-boot .mgb-bar i{display:block;width:40%;height:100%;border-radius:3px;background:#f5c542;animation:mgb-slide 1.2s ease-in-out infinite}' +
    '#mg-boot p{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}' +
    '@keyframes mgb-in{from{opacity:0}to{opacity:1}}@keyframes mgb-slide{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}' +
    '@media (prefers-reduced-motion:reduce){#mg-boot .mgb-bar i{animation:none;width:100%;opacity:.5}}' +
    '@media (max-height:500px){#mg-boot{gap:8px}#mg-boot img{width:64px;height:64px;border-radius:16px}}</style>' +
    '<img src="' + escHtml(href) + '" alt="" width="112" height="112">' +
    '<h1>' + heading + '</h1>' +
    '<div class="mgb-bar" role="progressbar" aria-label="Loading"><i></i></div>' +
    (desc ? '<p>' + escHtml(desc) + '</p>' : '') +
    '</div>'
  );
}
/** @param {string} html */
function canonicalOrigin(html) {
  const m = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i);
  const h = m && m[0].match(/href=(?:"([^"]+)"|'([^']+)')/i);
  const href = (h && (h[1] || h[2])) || metaContent(html, 'og:url');
  try {
    return href ? new URL(href).origin : '';
  } catch {
    return '';
  }
}
/** @param {string} html @param {{ type?: string, category?: string, play?: string, genre?: string }} o */
export function seoJsonLd(html, o) {
  const origin = canonicalOrigin(html);
  if (!origin) return null;
  const title = metaContent(html, 'og:title') || decodeEntities((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
  const description = metaContent(html, 'description') || metaContent(html, 'og:description');
  const image = metaContent(html, 'og:image');
  const type = o.type || 'WebApplication';
  /** @type {Record<string, unknown>} */
  const ld = {
    '@context': 'https://schema.org',
    '@type': type,
    name: title.split(/\s[—–|-]\s/)[0].trim() || title,
    url: origin + '/',
    description,
    ...(image ? { image } : {}),
    applicationCategory: o.category || (type === 'VideoGame' ? 'GameApplication' : 'UtilitiesApplication'),
    // This page is the web app: 'Web' only (round 8). The Android app is linked by sameAs, not claimed here.
    operatingSystem: 'Web',
    ...(o.genre ? { genre: o.genre } : {}),
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    author: { '@type': 'Person', name: 'Mohit Goenka', url: 'https://mohitgoenka.com/' },
    publisher: { '@type': 'Organization', name: "Mohit's Creations", url: 'https://mohitgoenka.com/apps/' },
    ...(o.play ? { sameAs: [`https://play.google.com/store/apps/details?id=${o.play}`] } : {}),
  };
  if (type === 'VideoGame') ld.gamePlatform = o.play ? ['Web browser', 'Android'] : ['Web browser'];
  return ld;
}

/** Where precompressed copies go: dist/.br/<file>.br. A dot folder, so express.static (dotfiles ignored) never serves
 *  it by its own name and the Android bundle step (it skips dot folders) never packs it. */
export const PRECOMPRESSED_DIR = '.br';
const PRECOMPRESS_RE = /\.(m?js|css|svg|json|html|txt|wasm)$/i;
const brotli = promisify(brotliCompress);

/**
 * Brotli (quality 11) copies of the hashed build files, for server-kit/seo's precompressedAssets(): about 15% fewer
 * bytes than the servers' on-the-fly brotli (quality 4), and no compression work per request. Only files ≥ 1 KB that
 * shrink by 10% or more. Returns how many were written and their bytes before → after.
 * @param {string} outDir @param {string} [assetsDir]
 */
export async function precompressAssets(outDir, assetsDir = 'assets') {
  const dir = join(outDir, assetsDir);
  let count = 0, before = 0, after = 0;
  if (!existsSync(dir)) return { count, before, after };
  const jobs = walk(dir).filter((f) => PRECOMPRESS_RE.test(f)).map(async (file) => {
    const raw = readFileSync(file);
    if (raw.length < 1024) return;
    const out = await brotli(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: raw.length, [zlibConstants.BROTLI_PARAM_MODE]: /\.(svg|json|html|txt|css|m?js)$/i.test(file) ? zlibConstants.BROTLI_MODE_TEXT : zlibConstants.BROTLI_MODE_GENERIC } });
    if (out.length > raw.length * 0.9) return;
    const dest = join(outDir, PRECOMPRESSED_DIR, relative(outDir, file) + '.br');
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, out);
    count++;
    before += raw.length;
    after += out.length;
  });
  await Promise.all(jobs);
  return { count, before, after };
}

/**
 * @param {{ sw?: boolean | { swSrc?: string, swDest?: string, include?: RegExp, exclude?: RegExp[], extra?: string[], lazyMaxBytes?: number }, preloadFonts?: boolean | { display?: boolean, body?: boolean }, kitPure?: boolean, pulse?: boolean | { endpoint?: string }, boot?: false | { resetKeys?: string[], keepKeys?: string[] }, seo?: false | { type?: 'VideoGame' | 'WebApplication', category?: string, play?: string, genre?: string, prerender?: boolean }, precompress?: boolean }} [options]
 * @returns {any[]}
 */
export function mgKit(options = {}) {
  const swOpts = options.sw === false ? null : typeof options.sw === 'object' ? options.sw : {};
  /** @type {string} */
  let outDir = 'dist';
  /** @type {string} */
  let base = '/';
  /** @type {string} */
  let assetsDir = 'assets';
  return [
    {
      // Kit modules only define things, except KIT_SIDE_EFFECTS: an app importing one name from the kit's index no
      // longer keeps every module the index re-exports (round 10). An app's own treeshake.moduleSideEffects still
      // applies (both must allow dropping a module). kitPure: false turns it off.
      name: 'mg-kit:pure',
      apply: 'build',
      /** @param {any} config */
      config(config) {
        if (options.kitPure === false) return;
        const own = config.build?.rolldownOptions?.treeshake?.moduleSideEffects;
        /** @param {string} id @param {boolean} external */
        const sideEffects = (id, external) => {
          if (isPureKitModule(id)) return false;
          if (typeof own === 'function') return own(id, external);
          return own ?? true;
        };
        return { build: { rolldownOptions: { treeshake: { moduleSideEffects: sideEffects } } } };
      },
    },
    {
      name: 'mg-kit:font-preload',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        /** @param {string} _html @param {any} ctx */
        handler(_html, ctx) {
          if (options.preloadFonts === false || !ctx.bundle) return;
          // preloadFonts: { display: false } skips Syne (34 KB) for apps whose first screen has no Syne text (it
          // still loads the moment a Syne heading shows, e.g. a dialog title); { body: false } skips DM Sans.
          const pf = typeof options.preloadFonts === 'object' ? options.preloadFonts : {};
          const wanted = [pf.display === false ? null : 'syne-latin-wght', pf.body === false ? null : 'dm-sans-latin-wght'].filter(Boolean);
          if (!wanted.length) return;
          const fontRe = new RegExp('(^|/)(' + wanted.join('|') + ')-[\\w-]+\\.woff2$');
          const tags = [];
          for (const fileName of Object.keys(ctx.bundle)) {
            if (fontRe.test(fileName) && !fileName.includes('italic')) {
              tags.push({ tag: 'link', attrs: { rel: 'preload', href: base + fileName, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head-prepend' });
            }
          }
          return tags;
        },
      },
    },
    {
      // The build time, for the footer's "Last Updated" (utils/builtAt.ts): document.lastModified is the time of
      // loading when a server sends index.html without a Last-Modified header.
      name: 'mg-kit:built',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        /** @param {string} html */
        handler(html) {
          if (/<meta[^>]+name=["']mg-built["']/i.test(html)) return;
          return [{ tag: 'meta', attrs: { name: 'mg-built', content: new Date().toISOString() }, injectTo: 'head' }];
        },
      },
    },
    {
      // A start-up error before the app mounts (round 13): a message with Reload / Reset instead of the splash forever.
      name: 'mg-kit:boot',
      apply: 'build',
      generateBundle() {
        if (options.boot === false) return;
        // @ts-ignore Rollup plugin context
        this.emitFile({ type: 'asset', fileName: 'mg-boot.js', source: readFileSync(join(HERE, 'boot.js'), 'utf8') });
      },
      transformIndexHtml: {
        order: 'post',
        /** @param {string} _html @param {any} ctx */
        handler(_html, ctx) {
          if (options.boot === false || !ctx.bundle) return;
          const b = typeof options.boot === 'object' ? options.boot : {};
          /** @type {Record<string, string>} */
          const attrs = { src: base + 'mg-boot.js' };
          if (b.resetKeys && b.resetKeys.length) attrs['data-reset-keys'] = JSON.stringify(b.resetKeys);
          if (b.keepKeys && b.keepKeys.length) attrs['data-keep-keys'] = JSON.stringify(b.keepKeys);
          return [{ tag: 'script', attrs, injectTo: 'head-prepend' }];
        },
      },
    },
    {
      name: 'mg-kit:pulse',
      apply: 'build',
      generateBundle() {
        if (options.pulse === false) return;
        // @ts-ignore Rollup plugin context
        this.emitFile({ type: 'asset', fileName: 'mg-pulse.js', source: readFileSync(join(HERE, 'pulse.js'), 'utf8') });
      },
      transformIndexHtml: {
        order: 'post',
        /** @param {string} _html @param {any} ctx */
        handler(_html, ctx) {
          if (options.pulse === false || !ctx.bundle) return;
          const endpoint = typeof options.pulse === 'object' && options.pulse.endpoint;
          /** @type {Record<string, string | boolean>} */
          const attrs = { src: base + 'mg-pulse.js', defer: true };
          if (endpoint) attrs['data-endpoint'] = endpoint;
          return [{ tag: 'script', attrs, injectTo: 'head' }];
        },
      },
    },
    {
      // Search basics from index.html's own tags: JSON-LD (schema.org VideoGame / WebApplication) and, when the
      // app doesn't ship its own, robots.txt + a one-URL sitemap.xml for its canonical origin.
      name: 'mg-kit:seo',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        /** @param {string} html @param {any} ctx */
        handler(html, ctx) {
          if (options.seo === false || !ctx.bundle) return;
          const o = options.seo || {};
          /** @type {any[]} */
          const tags = [];
          if (!/application\/ld\+json/.test(html)) {
            const ld = seoJsonLd(html, o);
            if (ld) tags.push({ tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(ld).replace(/</g, '\\u003c'), injectTo: 'head' });
          }
          // Crawlable first page inside an empty #root: the app icon, its name and description. React replaces it on
          // mount; search engines and link previews read it. People see it only when loading is slow (Mohit
          // 2026-12-16: "no need to deliberately show it, only if there is some delay"), so it fades in after 0.5 s.
          let out = html;
          if (o.prerender !== false && /<div id="root"><\/div>/.test(html)) {
            const block = bootSplash(html);
            if (block) out = html.replace('<div id="root"></div>', () => '<div id="root">' + block + '</div>');
          }
          if (out === html && !tags.length) return;
          return { html: out, tags };
        },
      },
      closeBundle() {
        if (options.seo === false) return;
        const index = join(outDir, 'index.html');
        if (!existsSync(index)) return;
        const origin = canonicalOrigin(readFileSync(index, 'utf8'));
        if (!origin) return;
        if (!existsSync(join(outDir, 'robots.txt'))) writeFileSync(join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
        if (!existsSync(join(outDir, 'sitemap.xml')))
          writeFileSync(join(outDir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${origin}/</loc></url>\n</urlset>\n`);
      },
    },
    {
      // dist/.br/assets/*.br (see precompressAssets); precompress: false turns it off.
      name: 'mg-kit:precompress',
      apply: 'build',
      /** @param {any} config */
      configResolved(config) {
        assetsDir = config.build.assetsDir || 'assets';
      },
      async closeBundle() {
        if (options.precompress === false || !existsSync(join(outDir, 'index.html'))) return;
        const r = await precompressAssets(outDir, assetsDir);
        if (r.count) console.log(`[mg-kit] ${r.count} brotli copies in ${PRECOMPRESSED_DIR}/: ${Math.round(r.before / 1024)} KB → ${Math.round(r.after / 1024)} KB`);
      },
    },
    {
      name: 'mg-kit:service-worker',
      apply: 'build',
      /** @param {any} config */
      configResolved(config) {
        outDir = resolve(config.root, config.build.outDir);
        base = config.base || '/';
      },
      closeBundle() {
        if (!swOpts) return;
        if (!existsSync(join(outDir, 'index.html'))) return; // e.g. SSR/server build
        const r = injectPrecache(outDir, { ...swOpts, base });
        console.log(`[mg-kit] sw.js written: ${r.count} precached files, version ${r.version}`);
      },
    },
  ];
}

export default mgKit;

// CLI: node vite-plugin-mg.mjs <outDir> [swSrc]
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2] ?? 'dist';
  const r = injectPrecache(resolve(dir), process.argv[3] ? { swSrc: process.argv[3] } : {});
  console.log(`[mg-kit] ${join(dir, 'sw.js')}: ${r.count} precached files, version ${r.version}`);
}
