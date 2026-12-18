/* generated from app-platform/ui-kit — edit there and re-sync. */
// Share what you wrote as a link: Trivio's "Your board", Ascend's saved quizzes and Spello's "Your puzzles" travel
// packed into the link's fragment (the part after #, e.g. https://trivio.mohitgoenka.com/#board=…). Browsers never
// send the fragment to a server, so the text goes from one person to the other with no copy kept anywhere.
// Packed form: "z" + base64url(deflate-raw(UTF-8)) where the browser can compress, else "t" + base64url(UTF-8).
// In the kit since round 10 (2026-12-19); it was the same file in jeopardy, kbc and wheeloffortune lib/shareLink.ts.

const toB64url = (bytes: Uint8Array): string => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64url = (s: string): Uint8Array<ArrayBuffer> | null => {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
};

/** Reads a stream to the end, giving up (null) past `maxBytes`: a crafted link can't inflate into megabytes. */
async function readCapped(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) { void reader.cancel().catch(() => {}); return null; }
      parts.push(value);
    }
  } catch {
    return null;
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

/** Packs text for a link fragment. */
export async function packText(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (canCompress()) {
    try {
      const packed = await readCapped(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')), bytes.length + 1024);
      if (packed) return `z${toB64url(packed)}`;
    } catch { /* plain below */ }
  }
  return `t${toB64url(bytes)}`;
}

/** The text back from packText's output, or null when it isn't one (or unpacks to more than `maxChars`). */
export async function unpackText(packed: string, maxChars: number): Promise<string | null> {
  const kind = packed[0];
  const bytes = fromB64url(packed.slice(1));
  if (!bytes || (kind !== 'z' && kind !== 't')) return null;
  let raw: Uint8Array | null = bytes;
  if (kind === 'z') {
    if (!canCompress()) return null;
    try {
      raw = await readCapped(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')), maxChars * 4);
    } catch {
      return null;
    }
  }
  if (!raw || raw.length > maxChars * 4) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    return text.length > maxChars ? null : text;
  } catch {
    return null;
  }
}

/** The packed value of `key` in a location hash ("#board=z…"), or null. */
export function fragmentValue(hash: string, key: string): string | null {
  const h = hash.replace(/^#/, '');
  for (const part of h.split('&')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq) === key) return part.slice(eq + 1) || null;
  }
  return null;
}

/** The link that opens `packed` under `key` on `appUrl` (the app's home page). */
export const shareLinkUrl = (appUrl: string, key: string, packed: string): string =>
  `${appUrl.replace(/#.*$/, '')}#${key}=${packed}`;

/** Takes the shared content out of the address bar once read, so a reload doesn't load it again. */
export function clearFragment(): void {
  try {
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  } catch { /* ignore */ }
}
