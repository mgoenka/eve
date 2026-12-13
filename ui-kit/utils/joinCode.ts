/* generated from app-platform/ui-kit — edit there and re-sync. */
import { roomCodeKey } from './names';

/**
 * Join screens say it: phones join a room over the internet (Cloud Run + Socket.IO), so any connection works and the
 * phones don't have to share the host's Wi-Fi. Kit: <JoinNetworkHint /> and RoomChip's QR sheet.
 */
export const JOIN_NETWORK_HINT = 'Join on Wi-Fi or mobile data. Phones don’t need to share a network.';
/** The same line with no internet, in the Android app (rooms run on the host's phone, found nearby). */
/** Offline with no way to join nearby (a browser): joining needs a connection. */
export const JOIN_OFFLINE_HINT = 'No internet: connect to Wi-Fi or mobile data to join.';
export const JOIN_NEARBY_HINT = 'No internet? Stay near the host with Bluetooth on: phones join nearby, even in airplane mode.';

/** Room codes the games use: letters, digits, space, '-' and '_' (rooms.ts normalises case and spaces). */
const SAFE_ROOM = /^[a-z0-9][a-z0-9 _-]*$/i;

export interface ParseJoinCodeOptions {
  /** Longest code accepted (default 24, the rooms.ts limit). */
  maxLength?: number;
  /**
   * Hosts whose room links are accepted, besides mohitgoenka.com, *.mohitgoenka.com, this page's own host
   * and localhost. A link to any other site gives null.
   */
  hosts?: string[];
}

function hostAllowed(host: string, extra: string[]): boolean {
  const h = host.toLowerCase();
  if (h === 'mohitgoenka.com' || h.endsWith('.mohitgoenka.com')) return true;
  if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]') return true;
  try {
    if (typeof window !== 'undefined' && window.location && h === window.location.hostname.toLowerCase()) return true;
  } catch {
    /* ignore */
  }
  return extra.some((x) => x.toLowerCase() === h);
}

function clean(v: string | null, maxLength: number): string | null {
  if (v == null) return null;
  const t = v.trim().replace(/\s+/g, ' ');
  return t && t.length <= maxLength && SAFE_ROOM.test(t) ? t : null;
}

/**
 * The room code in a scanned QR: a room link (`https://<app>.mohitgoenka.com/?join=CODE`) or a bare CODE.
 * Null for anything else (other sites, links without `join`, unsafe characters, too long).
 */
export function parseJoinCode(text: unknown, options: ParseJoinCodeOptions = {}): string | null {
  if (typeof text !== 'string') return null;
  const maxLength = options.maxLength ?? 24;
  const raw = text.trim();
  if (!raw || raw.length > 2048) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.includes('/') || raw.includes('?')) {
    let url: URL;
    try {
      url = new URL(raw, 'https://mohitgoenka.com');
    } catch {
      return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    // A relative link ('/?join=x', '?join=x') resolves against the base above, which is allowed.
    if (!hostAllowed(url.hostname, options.hosts ?? [])) return null;
    return clean(url.searchParams.get('join'), maxLength);
  }
  return clean(raw, maxLength);
}

/** This app's join link for a room: this page's origin and path with `?join=<room code>` (lowercase letters and digits). */
export function roomJoinUrl(room: string): string {
  if (typeof window === 'undefined' || !window.location) return '';
  const code = roomCodeKey(room);
  return code ? `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(code)}` : '';
}
