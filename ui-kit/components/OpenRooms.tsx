/* generated from app-platform/ui-kit — edit there and re-sync. */
/**
 * "Join an open room" on a landing / join screen (docs/open-rooms.md): rooms on this Wi-Fi, rooms nearby (the
 * Android app, no internet needed) and rooms this device was in, each one tap to join. Shows nothing at all when
 * there are none, so an empty screen looks as before. Plain buttons in order (D-pad and TV friendly).
 */
import { useEffect, useRef, useState } from 'react';
import { cx } from '../utils/cx';
import { displayRoomName } from '../utils/names';
import { OPEN_ROOM_TAGS, watchOpenRooms, type OpenRoomRow, type OpenRoomSource } from '../utils/openRooms';
import { trackPulse } from '../utils/pulse';
import { Button } from './Button';
import { UsersIcon } from './icons';

export interface OpenRoomsProps {
  /** The app's id, as for rememberRoom (recent rooms are kept per app). */
  appId: string;
  /** Where the app's server is ('' = this site, the default). */
  apiBase?: string;
  /** Join this room (its code, lowercase): fill the room field and join as the app's own Join button does. */
  onJoin: (code: string, source: OpenRoomSource) => void;
  className?: string;
  /** Also list rooms nearby phones offer (the Android app with Nearby; nothing on the web). */
  nearby?: boolean;
  /** The app's nearby scope if it isn't appId (its nearbyTransport scope; only ?nearbyDev=1 tabs use it). */
  nearbyScope?: string;
  /** Heading above the list (default "Join an open room"). */
  title?: string;
}

const players = (n: number | undefined) => (n === 1 ? '1 player' : `${n ?? 0} players`);

export function OpenRooms({ appId, apiBase = '', onJoin, className, nearby = false, nearbyScope, title = 'Join an open room' }: OpenRoomsProps) {
  const [rows, setRows] = useState<OpenRoomRow[]>([]);
  const join = useRef(onJoin);
  join.current = onJoin;
  useEffect(() => watchOpenRooms({ appId, apiBase, nearby, nearbyScope: nearbyScope ?? appId, onChange: setRows }), [appId, apiBase, nearby, nearbyScope]);
  if (!rows.length) return null;
  return (
    <section aria-label={title} className={cx('w-full', className)} data-open-rooms="">
      <h2 className="mb-2 text-center text-sm font-semibold text-mg-muted">{title}</h2>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => {
          const name = displayRoomName(r.code);
          const tag = OPEN_ROOM_TAGS[r.source];
          return (
            <li key={r.code}>
              <Button
                variant="secondary"
                fullWidth
                aria-label={`Join ${name}${r.label ? ` (${r.label})` : ''}, ${tag}${r.players ? `, ${players(r.players)}` : ''}`}
                onClick={() => {
                  trackPulse('use', `open-room-join-${r.source}`);
                  join.current(r.code, r.source);
                }}
              >
                <span className="font-semibold text-mg-gold">{name}</span>
                {r.label ? <span className="inline-block max-w-[9rem] truncate align-bottom text-mg-text-2">{r.label}</span> : null}
                <span className="rounded-full border border-mg-border px-2 py-0.5 text-xs font-medium text-mg-muted">{tag}</span>
                {/* 0 = no phones joined yet (the host's own players aren't counted), so show nothing rather than "0". */}
                {r.players ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-mg-muted" title={players(r.players)}>
                    <UsersIcon size={14} />
                    {r.players}
                  </span>
                ) : null}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
