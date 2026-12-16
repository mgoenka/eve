/* generated from app-platform/ui-kit — edit there and re-sync. */
// Shape check for Google's Search suggestions HTML (groundingMetadata.searchEntryPoint.renderedContent).
// Plain erasable TypeScript, no imports: servers may import it too.

const MAX_HTML = 40_000;
const BAD = /<\s*\/?\s*(script|iframe|frame|object|embed|form|input|button|meta|link|base|textarea|select|animate|set|animatemotion|animatetransform|foreignobject)\b|\bon[a-z]+\s*=|javascript:|vbscript:|@import|expression\s*\(/i;
const GOOGLE_SEARCH = /^https:\/\/www\.google\.[a-z.]{2,10}\/search\?/i;
const NAMED: Record<string, string> = { colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')', sol: '/', bsol: '\\', quot: '"', apos: "'", lt: '<', gt: '>', equals: '=', period: '.', amp: '&' };

/**
 * What the browser reads: character references decoded (attribute values are; "&#106;avascript:" is javascript:),
 * CSS escapes too ("\\75 rl(" is url( in a style), so the checks below can't be dodged by spelling.
 */
function normalized(html: string): string {
  let out = html;
  for (let i = 0; i < 2; i++) {
    out = out
      .replace(/&#x([0-9a-f]{1,6});?/gi, (_, h: string) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16))))
      .replace(/&#(\d{1,7});?/g, (_, d: string) => String.fromCodePoint(Math.min(0x10ffff, Number(d))))
      .replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m);
  }
  return out.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h: string) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16)))).replace(/[\t\n\r]/g, '');
}

/** True for HTML shaped like Google's renderedContent: no active content, every link a Google search. */
export function isSearchSuggestionsHtml(html: unknown): html is string {
  if (typeof html !== 'string' || html.length < 20 || html.length > MAX_HTML || BAD.test(html)) return false;
  const plain = normalized(html);
  if (BAD.test(plain)) return false;
  const hrefs = [...html.matchAll(/\b(?:href|src|xlink:href|action|formaction)\s*=\s*(["']?)([^"'\s>]*)\1/gi)].map((m) => m[2]!.replace(/&amp;/g, '&'));
  if (hrefs.length === 0) return false;
  // url(...) in CSS may only be a data: URL (Google's logo is inline SVG).
  if ([...plain.matchAll(/url\(\s*(["']?)([^"')]*)\1\s*\)/gi)].some((m) => !/^data:/i.test(m[2]!.trim()))) return false;
  return hrefs.every((h) => GOOGLE_SEARCH.test(h));
}
