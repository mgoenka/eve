/* generated from app-platform/ui-kit — edit there and re-sync. */
import { showToast } from './toastBus';
import { tagShareText, tagShareUrl } from './shareTag';

export { tagShareText, tagShareUrl };

export interface ShareData {
  title?: string;
  text?: string;
  url?: string;
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Copy text to the clipboard and show a toast. */
export async function copyToClipboard(text: string, toastMessage: string | false = 'Copied to clipboard'): Promise<boolean> {
  const ok = await copyText(text);
  if (toastMessage !== false) {
    showToast(ok ? { message: toastMessage, tone: 'success' } : { message: "Couldn't copy — long-press to copy instead", tone: 'error' });
  }
  return ok;
}

/**
 * What the copy fallback puts on the clipboard: the text and the link (one line each, the way a phone's share sheet
 * sends both), the link alone when there is no text, the text alone when it already carries the link. With no link:
 * the title on its own first line, then the text (the text alone when it already names the title; the title alone
 * when there is no text). It used to copy only the link when one was given, so a desktop "Share result" lost the
 * result itself; and it used to paste the title after the text, so a text ending in a link came out as "…?s=share Day 1".
 */
export function shareFallbackText(payload: ShareData, data: ShareData = payload): string {
  const text = payload.text?.trim();
  if (payload.url) {
    if (!text) return payload.url;
    if (text.includes(payload.url) || (data.url && text.includes(data.url))) return text;
    return `${text}\n${payload.url}`;
  }
  const title = (payload.title ?? data.title)?.trim();
  if (!text) return title || '';
  if (!title || text.toLowerCase().includes(title.toLowerCase())) return text;
  return `${title}\n${text}`;
}

/**
 * Web Share sheet on phones; falls back to copying the link (or text) with a "Link copied" toast.
 * Returns what happened so callers can react.
 */
export async function shareOrCopy(data: ShareData, opts: { copiedMessage?: string } = {}): Promise<ShareResult> {
  const payload: ShareData = {};
  if (data.title) payload.title = data.title;
  if (data.text) payload.text = tagShareText(data.text);
  if (data.url) payload.url = tagShareUrl(data.url);
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(payload))) {
      await navigator.share(payload);
      return 'shared';
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    /* otherwise fall back to copy */
  }
  const text = shareFallbackText(payload, data);
  if (!text) return 'failed';
  const linkOnly = !!payload.url && text === payload.url;
  const ok = await copyToClipboard(text, opts.copiedMessage ?? (linkOnly ? 'Link copied' : 'Copied to clipboard'));
  return ok ? 'copied' : 'failed';
}
