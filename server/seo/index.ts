// Synced from app-platform/server-kit/seo/index.ts. Do not edit here. VERSION eca1d61 2026-12-28T21:14:38Z
// Link previews and crawl hygiene for the apps' Express servers (no dependencies).
//   import { withPreview, isAssetMiss, safeRoomMap } from "./server/seo/index.ts";
// - withPreview(html, { title, description, image, url }): the app's index.html with its <title>, meta
//   description and Open Graph / Twitter tags replaced, so a shared link (?t=..., ?b=..., /room codes) shows
//   its own preview in chats. Values are escaped; nothing else in the page changes.
// - isAssetMiss(path): true for paths that should 404 instead of getting the SPA's index.html (files with
//   an extension, /.well-known/*), so crawlers and the Play App Links check don't see "soft 404s".
// - safeRoomMap(): an object with no prototype, safe to index with any user-typed room code.
// - precompressedAssets(distDir): serves the build's brotli-11 copies of /assets/* (ui-kit's Vite plugin writes them
//   to dist/.br/) to browsers that accept br: ~15% fewer bytes than on-the-fly compression, and no work per request.
//   A file the build doesn't have (an old hash, a *.js.map) gets a quiet 404 here instead of a logged ENOENT stack.

import { createReadStream, readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";

export interface Preview {
  title?: string;
  description?: string;
  /** Absolute https URL of a 1200x630 image. */
  image?: string;
  /** Absolute canonical URL for og:url (the page itself keeps its canonical link). */
  url?: string;
}

const MAX_TITLE = 90;
const MAX_DESC = 200;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Trim, collapse whitespace, drop control characters, cap the length (with an ellipsis). */
export function clean(s: unknown, max: number): string {
  if (typeof s !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const t = s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  // Cut by whole characters: slicing UTF-16 units could leave half an emoji ("�" in the chat preview).
  let out = "";
  for (const ch of t) {
    if (out.length + ch.length > max - 1) break;
    out += ch;
  }
  return out.trimEnd() + "…";
}

function setMeta(html: string, key: string, value: string): string {
  const v = escapeHtml(value);
  const k = key.replace(/[:.]/g, "\\$&");
  const tag = new RegExp(`<meta\\b[^>]*\\b(?:name|property)=(["'])${k}\\1[^>]*>`, "i");
  const m = html.match(tag);
  if (m) {
    // Function replacements throughout: a "$&" or "$`" in a shared title would otherwise expand into the tag's text.
    const replaced = m[0].replace(/\bcontent=("[^"]*"|'[^']*')/i, () => `content="${v}"`);
    return html.replace(m[0], () => (replaced === m[0] && !/\bcontent=/i.test(m[0]) ? m[0].replace(/\s*\/?>$/, () => ` content="${v}" />`) : replaced));
  }
  const attr = key.startsWith("og:") ? "property" : "name";
  return html.replace(/<\/head>/i, () => `<meta ${attr}="${key}" content="${v}" />\n</head>`);
}

export function withPreview(html: string, p: Preview): string {
  let out = html;
  const title = clean(p.title, MAX_TITLE);
  const desc = clean(p.description, MAX_DESC);
  if (title) {
    out = out.replace(/<title>[^<]*<\/title>/i, () => `<title>${escapeHtml(title)}</title>`);
    out = setMeta(out, "og:title", title);
    out = setMeta(out, "twitter:title", title);
  }
  if (desc) {
    out = setMeta(out, "description", desc);
    out = setMeta(out, "og:description", desc);
    out = setMeta(out, "twitter:description", desc);
  }
  if (p.image && /^https:\/\//.test(p.image)) {
    out = setMeta(out, "og:image", p.image);
    out = setMeta(out, "twitter:image", p.image);
  }
  if (p.url && /^https:\/\//.test(p.url)) out = setMeta(out, "og:url", p.url);
  return out;
}

/**
 * Paths that must not fall through to index.html: anything with a file extension (up to 12 letters, so
 * .webmanifest is a real 404 too, not the app page with 200; 2026-12-24), and /.well-known/.
 */
export function isAssetMiss(path: string): boolean {
  if (path.startsWith("/.well-known/")) return true;
  const last = path.split("/").pop() ?? "";
  return /\.[a-z0-9]{1,12}$/i.test(last);
}

/** A room table safe to index with any string (no "constructor" / "__proto__" surprises). */
export function safeRoomMap<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

/** First value of a query parameter as a string ("" when missing or not a string). */
export function queryString(q: unknown): string {
  if (typeof q === "string") return q;
  if (Array.isArray(q) && typeof q[0] === "string") return q[0];
  return "";
}

/**
 * Express handler for /.well-known/assetlinks.json (Android App Links): lets the Play app (signed with these
 * certificate SHA-256 fingerprints, from Play's app-signing key) open https links to this site.
 *   app.get("/.well-known/assetlinks.json", assetLinks("com.mohitgoenka.covert", ["AB:CD:…"]));
 */
export function assetLinks(packageName: string, sha256: string[]) {
  const body = JSON.stringify([
    { relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: packageName, sha256_cert_fingerprints: sha256 } },
  ]);
  return (_req: unknown, res: { setHeader(k: string, v: string): unknown; end(b: string): unknown }) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.end(body);
  };
}

/** Content types of the files the kit precompresses (vite-plugin-mg.mjs PRECOMPRESS_RE). */
const BR_TYPES: Record<string, string> = {
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  json: "application/json; charset=utf-8",
  html: "text/html; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  wasm: "application/wasm",
};

/** True when an Accept-Encoding header allows br (a "br;q=0" refuses it). */
export function acceptsBrotli(header: unknown): boolean {
  const v = Array.isArray(header) ? header.join(",") : typeof header === "string" ? header : "";
  return v.split(",").some((part) => {
    const [name, ...params] = part.trim().split(";");
    if (name?.trim().toLowerCase() !== "br") return false;
    const q = params.map((x) => x.trim()).find((x) => /^q=/i.test(x));
    return !q || Number(q.slice(2)) > 0;
  });
}

type BrReq = { method?: string; path: string; headers: Record<string, string | string[] | undefined> };
type BrRes = { statusCode: number; headersSent?: boolean; setHeader(k: string, v: string | number): unknown; removeHeader(k: string): unknown; end(): unknown; destroy?(): unknown };

/**
 * Express middleware for /assets: the build's brotli copy (dist/.br/assets/<file>.br) to a browser that accepts br,
 * with the same year-long immutable caching as express.static; anything else (no copy, no br, a Range request, HEAD
 * included) goes on to express.static and compression() as before. Mount it before them:
 *   app.use("/assets", precompressedAssets(DIST));
 *   app.use("/assets", express.static(path.join(DIST, "assets"), { immutable: true, maxAge: "1y", fallthrough: false, index: false }));
 * The list of copies is read once at startup, so a request only looks up a name: no path is built from the URL.
 */
export function precompressedAssets(distDir: string, opts: { dir?: string; quietMisses?: boolean } = {}) {
  const root = join(distDir, ".br", opts.dir ?? "assets");
  const files = new Map<string, { size: number; etag: string; type: string }>();
  // Every plain file in dist/assets, read once (round 12): a request for a file the build doesn't have (an old hash
  // after a deploy, a crawler's *.js.map) is answered 404 here, quietly. Before, it went on to express.static with
  // fallthrough: false, whose 404 error reached Express's final handler, which logs it with a stack:
  // "[Error: ENOENT: no such file or directory, stat '/app/dist/assets/….js.map']" in many apps' live logs.
  const plain = new Set<string>();
  const dir = join(distDir, opts.dir ?? "assets");
  if (opts.quietMisses !== false) {
    try {
      for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
        if (!e.isFile()) continue;
        const rel = join(e.parentPath, e.name).slice(dir.length + 1).split(sep).join("/");
        plain.add(rel);
      }
    } catch {
      /* no assets folder (dev, tests): every request goes on as before */
    }
  }
  try {
    for (const name of readdirSync(root)) {
      if (!name.endsWith(".br")) continue;
      const file = name.slice(0, -3);
      const type = BR_TYPES[file.split(".").pop()?.toLowerCase() ?? ""];
      if (!type) continue;
      const st = statSync(join(root, name));
      if (!st.isFile()) continue;
      files.set(file, { size: st.size, etag: `W/"br-${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`, type });
    }
  } catch {
    /* no precompressed copies (an older build, or precompress: false): everything goes on as before */
  }
  /** A file written after startup (a rebuild under a running dev server) is found too; a miss costs one stat. */
  const builtSince = (name: string): boolean => {
    if (!name || name.includes("..") || /[\\\0:]/.test(name)) return false;
    try {
      if (!statSync(join(dir, name)).isFile()) return false;
    } catch {
      return false;
    }
    plain.add(name);
    return true;
  };
  return (req: BrReq, res: BrRes, next: () => void): void => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    let name: string;
    try {
      name = decodeURIComponent(req.path.replace(/^\//, ""));
    } catch {
      return next();
    }
    if (plain.size && !plain.has(name) && !files.has(name) && !builtSince(name)) {
      res.statusCode = 404;
      res.setHeader("Cache-Control", "no-store");
      res.end();
      return;
    }
    if (!files.size || req.headers.range) return next();
    const f = files.get(name);
    if (!f || !acceptsBrotli(req.headers["accept-encoding"])) return next();
    res.setHeader("Content-Type", f.type);
    res.setHeader("Content-Encoding", "br");
    res.setHeader("Vary", "Accept-Encoding");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("ETag", f.etag);
    if (req.headers["if-none-match"] === f.etag) {
      res.statusCode = 304;
      res.end();
      return;
    }
    res.setHeader("Content-Length", f.size);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(join(root, name + ".br"))
      .on("error", () => {
        // The copy vanished or can't be read: the plain file instead (nothing sent yet), else cut the response.
        if (res.headersSent) return void res.destroy?.();
        for (const h of ["Content-Type", "Content-Encoding", "Content-Length", "ETag"]) res.removeHeader(h);
        next();
      })
      .pipe(res as unknown as NodeJS.WritableStream);
  };
}
