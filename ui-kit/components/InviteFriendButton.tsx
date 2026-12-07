/* generated from app-platform/ui-kit — edit there and re-sync. */
// "Invite a friend" on a phone that is in a room: shares (or copies) the room's join link, so a player can bring in
// someone who arrives late without walking over to the host screen. Online rooms only: a nearby (no-internet) room
// has no link, so leave it out there (`socket.mode !== 'local'`). The kit copy of the games' components/InviteFriendButton.
import { shareOrCopy } from '../utils/share';
import { trackPulse } from '../utils/pulse';
import { displayRoomName } from '../utils/names';
import { roomJoinUrl } from '../utils/joinCode';
import { cx } from '../utils/cx';
import { CopyIcon, ShareIcon } from './icons';

export interface InviteFriendButtonProps {
  /** The room code. Nothing shows without one. */
  room: string;
  /** Share sheet title, e.g. "Mohit's Derby". */
  title: string;
  /** Share text. Default "Join my game (room Comet42)". */
  text?: string;
  /** The join link. Default this page with ?join=<room code> (roomJoinUrl). */
  url?: string;
  className?: string;
}

export function InviteFriendButton({ room, title, text, url, className }: InviteFriendButtonProps) {
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  if (!room) return null;
  return (
    <button
      type="button"
      onClick={() => {
        trackPulse('use', 'invite');
        void shareOrCopy({ title, text: text ?? `Join my game (room ${displayRoomName(room)})`, url: url ?? roomJoinUrl(room) }, { copiedMessage: 'Invite link copied' });
      }}
      className={cx('min-h-11 inline-flex items-center justify-center gap-2 px-5 rounded-xl text-sm font-semibold border border-mg-gold/40 bg-mg-gold/10 text-mg-gold hover:bg-mg-gold/20 transition-colors', className)}
    >
      {canShare ? <ShareIcon size={16} /> : <CopyIcon size={16} />}
      {canShare ? 'Invite a friend' : 'Copy invite link'}
    </button>
  );
}

export default InviteFriendButton;
