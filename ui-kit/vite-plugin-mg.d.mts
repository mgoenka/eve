/* generated from app-platform/ui-kit — edit there and re-sync. */
export interface MgSwOptions {
  /** Service worker source. Default: ui-kit/sw-template.js. Use 'public/sw.js' to keep a custom worker (placeholders optional). */
  swSrc?: string;
  /** Output file name inside outDir. Default 'sw.js'. */
  swDest?: string;
  include?: RegExp;
  exclude?: RegExp[];
  /** Extra URLs to precache. */
  extra?: string[];
  /** Built files larger than this (bytes) are cached on first use instead of precached; the first paint's files always are. Default 100 KB. */
  lazyMaxBytes?: number;
}
export interface MgKitOptions {
  /** false disables sw.js generation. */
  sw?: boolean | MgSwOptions;
  /** Inject <link rel="preload"> for Syne + DM Sans. Default true. */
  /** Preload the kit fonts (default true). { display: false }: not Syne (apps whose first screen has no Syne text). */
  preloadFonts?: boolean | { display?: boolean; body?: boolean };
  /** Kit modules count as side-effect free (except the few that act on load), so unused ones drop out. Default true. */
  kitPure?: boolean;
  /** Anonymous usage counts (mg-pulse.js). false turns it off; endpoint sends beacons elsewhere. Default on. */
  pulse?: boolean | { endpoint?: string };
  /** mg-boot.js: a start-up error before the app mounts shows "Something went wrong" with Reload (and Reset saved data
   *  for resetKeys, never keepKeys: the same lists as the app's ErrorBoundary) instead of the splash forever. Default on. */
  boot?: false | { resetKeys?: string[]; keepKeys?: string[] };
  /** JSON-LD from index.html's tags, plus robots.txt / sitemap.xml when public/ has none. false turns it off. */
  seo?: false | MgSeoOptions;
  /** Brotli-11 copies of the hashed build files in dist/.br/ (served by server-kit/seo precompressedAssets). Default true. */
  precompress?: boolean;
}
export interface MgSeoOptions {
  /** schema.org type. Default 'WebApplication'. */
  type?: 'VideoGame' | 'WebApplication';
  /** applicationCategory, e.g. 'GameApplication', 'UtilitiesApplication'. */
  category?: string;
  /** Google Play package, if the app is on Play (adds sameAs and "Android"). */
  play?: string;
  genre?: string;
  /** Put the app's name and description inside an empty #root at build (replaced on mount). Default true. */
  prerender?: boolean;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export declare function mgKit(options?: MgKitOptions): any[];
export declare function injectPrecache(outDir: string, opts?: MgSwOptions & { base?: string }): { version: string; count: number };
export declare const PRECOMPRESSED_DIR: string;
export declare function precompressAssets(outDir: string, assetsDir?: string): Promise<{ count: number; before: number; after: number }>;
export default mgKit;
