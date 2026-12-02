/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * When this page was built, for the footer's "Last Updated" line. The kit's Vite plugin writes the build time into
 * index.html (<meta name="mg-built">); without it, document.lastModified is used, which is the time of loading
 * when a server sends index.html without a Last-Modified header (Eve's footer said "now" on every visit).
 */
export const BUILT_META = 'mg-built';

export function pageBuiltAt(doc: Pick<Document, 'lastModified' | 'querySelector'> | undefined = typeof document !== 'undefined' ? document : undefined): Date {
  if (!doc) return new Date();
  const meta = doc.querySelector<HTMLMetaElement>(`meta[name="${BUILT_META}"]`)?.getAttribute('content');
  const built = meta ? new Date(meta) : null;
  if (built && !Number.isNaN(built.getTime())) return built;
  return new Date(doc.lastModified);
}
