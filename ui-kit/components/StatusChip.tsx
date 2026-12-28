/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cx } from '../utils/cx';
import { isImeEnter } from '../utils/keyShortcut';
import { JOIN_NEARBY_HINT, JOIN_NETWORK_HINT, JOIN_OFFLINE_HINT } from '../utils/joinCode';
import { nearbyAvailable } from '../utils/nearby';
import { copyToClipboard, shareOrCopy } from '../utils/share';
import { ROOM_CODE_MAX, displayRoomName, nameKey, roomCodeKey } from '../utils/names';
import { CopyIcon, DoorIcon, QrCodeIcon, ShareIcon } from './icons';
import { Button } from './Button';
import { LazyQRCode } from './LazyQRCode';
import { Modal } from './Modal';
import { withMojoMark } from './Mojo';

export type ChipTone = 'neutral' | 'gold' | 'success' | 'warning' | 'danger' | 'info';
const tones: Record<ChipTone, string> = {
  neutral: 'border-mg-border bg-mg-surface text-mg-text-2',
  gold: 'border-mg-gold/35 bg-mg-gold/10 text-mg-gold',
  success: 'border-mg-success/35 bg-mg-success/10 text-emerald-300',
  warning: 'border-mg-warning/40 bg-mg-warning/10 text-amber-200',
  danger: 'border-mg-danger/40 bg-mg-danger/10 text-rose-300',
  info: 'border-mg-info/40 bg-mg-info/10 text-sky-300',
};

export interface StatusChipProps {
  /** Short label, e.g. "Round" or "Players". Wraps between words if needed; never cut mid-word. */
  label?: ReactNode;
  /** The value, e.g. "3 / 10". */
  value?: ReactNode;
  icon?: ReactNode;
  tone?: ChipTone;
  /** Makes it a button (44px tall target). */
  onClick?: () => void;
  /** Accessible name when it is a button and the text alone isn't clear. */
  'aria-label'?: string;
  title?: string;
  className?: string;
}

/** Pill for game state (round, timer, players…): 44px tall, wraps between words, tabular numbers. */
export function StatusChip({ label, value, icon, tone = 'neutral', onClick, title, className, ...aria }: StatusChipProps) {
  const body = (
    <>
      {icon ? <span className="inline-flex shrink-0" aria-hidden="true">{icon}</span> : null}
      {label != null ? <span className="min-w-0 break-normal">{withMojoMark(label)}</span> : null}
      {value != null ? <span className="font-semibold tabular-nums">{withMojoMark(value)}</span> : null}
    </>
  );
  const cls = cx('inline-flex min-h-11 max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full border px-3.5 py-1 text-sm leading-tight', tones[tone], className);
  return onClick ? (
    <button type="button" onClick={onClick} title={title} aria-label={aria['aria-label']} className={cx(cls, 'transition-colors hover:brightness-110')}>
      {body}
    </button>
  ) : (
    <span className={cls} title={title} role={aria['aria-label'] ? 'img' : undefined} aria-label={aria['aria-label']}>
      {body}
    </span>
  );
}

export interface RoomChipProps {
  /** Room / join code, shown in full (never shortened). */
  code: string;
  /** What the room is called, for screen readers and the QR sheet's title. Default "Room". Not shown: the icon is. */
  label?: string;
  /** The chip's icon in place of the word (default a door). */
  icon?: ReactNode;
  /** Join link: enables the QR button (opens a large QR code) and copying the link instead of the code. */
  joinUrl?: string;
  /** Your own QR handler instead of the built-in sheet. */
  onQr?: () => void;
  /** Copy button (default true). */
  copy?: boolean;
  /**
   * Tap the room name to rename it in place (Enter or tapping away saves, Escape cancels); gets the new name,
   * trimmed, only when it changed. Without it the name is plain text.
   */
  onRename?: (next: string) => void;
  /** Longest name onRename accepts (default ROOM_CODE_MAX, 10). */
  maxLength?: number;
  className?: string;
}

/** True while the device says it has no network. */
function useOffline(): boolean {
  const [off, setOff] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const on = () => setOff(navigator.onLine === false);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
  return off;
}

/**
 * "Join on Wi-Fi or mobile data…" (JOIN_NETWORK_HINT), a quiet line for under a join QR code or room code. With no
 * internet in the Android app (which can play nearby) it says how to join nearby instead (JOIN_NEARBY_HINT).
 */
export function JoinNetworkHint({ className }: { className?: string }) {
  const offline = useOffline();
  // Offline: nearby joining where this device has it (the Android app, ?nearbyDev=1), else say a connection is needed.
  return <p className={cx('text-center text-xs text-mg-muted', className)}>{offline ? (nearbyAvailable() ? JOIN_NEARBY_HINT : JOIN_OFFLINE_HINT) : JOIN_NETWORK_HINT}</p>;
}

/**
 * Room chip: a door icon (no "Room" word), the room name in full, 44px copy and QR buttons; the built-in QR sheet
 * shows the join link large for a TV or phone. With onRename, tapping the name edits it right there.
 */
export function RoomChip({ code, label = 'Room', icon, joinUrl, onQr, copy = true, onRename, maxLength = ROOM_CODE_MAX, className }: RoomChipProps) {
  const [qrOpen, setQrOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  // Codes stay lowercase on the wire; the chip shows the first letter as a capital (Mohit 2026-12-02).
  const shown = displayRoomName(code);
  const [draft, setDraft] = useState(shown);
  const input = useRef<HTMLInputElement>(null);
  // Outside React state: the blur that can follow Enter or Escape (the field leaves the page) runs before the
  // re-render, so it would save again (a second rename on Enter, the typed name after Escape).
  const editingNow = useRef(false);
  const showQr = !!onQr || !!joinUrl;
  useEffect(() => { if (!editing) setDraft(shown); }, [shown, editing]);
  useEffect(() => { if (editing) input.current?.select(); }, [editing]);
  const startEdit = () => { editingNow.current = true; setEditing(true); };
  const cancel = () => { editingNow.current = false; setDraft(shown); setEditing(false); };
  const save = () => {
    if (!editingNow.current) return;
    editingNow.current = false;
    setEditing(false);
    // Room codes are letters and digits only, no spaces, and short (Mohit 2026-12-05); they go out lowercase.
    const next = roomCodeKey(draft).slice(0, maxLength);
    if (next && nameKey(next) !== nameKey(code)) onRename?.(next);
  };
  // In a narrow box the code shortens with … (full code in its label) so Copy and QR stay inside the chip (round 8).
  return (
    <span className={cx('inline-flex min-h-11 max-w-full items-center gap-1 rounded-full border border-mg-gold/35 bg-mg-gold/10 pl-3 pr-1 text-sm text-mg-gold', className)}>
      <span className="inline-flex shrink-0 text-mg-muted" aria-hidden="true" title={label}>{icon ?? <DoorIcon size={16} />}</span>
      {editing ? (
        <input
          ref={input}
          value={draft}
          maxLength={maxLength}
          aria-label={`New ${label.toLowerCase()} name`}
          onChange={(e) => setDraft(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, maxLength))}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeEnter(e)) { e.preventDefault(); save(); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
          }}
          className="h-9 w-[10ch] min-w-0 rounded-full border border-mg-gold/50 bg-mg-surface px-2 font-mono text-base font-bold text-mg-gold focus:outline-none focus:ring-2 focus:ring-mg-gold"
        />
      ) : onRename ? (
        <button
          type="button"
          onClick={startEdit}
          aria-label={`${label} ${shown}. Tap to rename`}
          title="Tap to rename"
          className="min-h-11 min-w-0 truncate whitespace-nowrap rounded-full px-1 font-mono text-base font-bold tracking-[0.15em] hover:bg-mg-gold/15"
        >
          {shown}
        </button>
      ) : (
        <span className="min-w-0 truncate whitespace-nowrap font-mono text-base font-bold tracking-[0.15em]" title={shown} aria-label={`${label} ${shown}`}>{shown}</span>
      )}
      {copy ? (
        <button
          type="button"
          aria-label={joinUrl ? 'Copy join link' : 'Copy room code'}
          title={joinUrl ? 'Copy join link' : 'Copy room code'}
          onClick={() => void copyToClipboard(joinUrl ?? code.toLowerCase(), joinUrl ? 'Join link copied' : 'Room code copied')}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-mg-gold/15"
        >
          <CopyIcon size={18} />
        </button>
      ) : null}
      {showQr ? (
        <button
          type="button"
          aria-label="Show QR code to join"
          title="Show QR code to join"
          onClick={() => (onQr ? onQr() : setQrOpen(true))}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-mg-gold/15"
        >
          <QrCodeIcon size={18} />
        </button>
      ) : null}
      {joinUrl && !onQr ? (
        <Modal open={qrOpen} onClose={() => setQrOpen(false)} title={`Join ${label.toLowerCase()} ${shown}`} size="sm">
          <div className="flex flex-col items-center gap-3">
            <LazyQRCode value={joinUrl} size={240} label={`QR code to join ${shown}`} />
            <p className="break-all text-center text-sm text-mg-muted">{joinUrl}</p>
            {/* Send the invite from this phone (WhatsApp, Messages…) in one tap; copies the link where there's no share sheet. */}
            <Button variant="secondary" onClick={() => void shareOrCopy({ title: `Join ${shown}`, text: `Join ${label.toLowerCase()} ${shown}`, url: joinUrl }, { copiedMessage: 'Join link copied' })}>
              Share invite <ShareIcon size={16} />
            </Button>
            <JoinNetworkHint />
          </div>
        </Modal>
      ) : null}
    </span>
  );
}
