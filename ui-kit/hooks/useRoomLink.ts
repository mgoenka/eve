// React hook for this device's link to its room (utils/roomLink.ts): `{ down, unreachable }` while `enabled`
// (seated, joining, hosting a room). Same behaviour as the six games' lib/roomLink.ts useRoomLink (round 12 kit copy):
//   const link = useRoomLink(socket, joined || connecting);
//   const notice = phoneLinkNotice({ ...link, retrying: socket.active, hostAway });
import { useEffect, useState } from 'react';
import { ROOM_LINK_UP, watchRoomLink } from '../utils/roomLink';
import type { RoomLink, RoomLinkSocket } from '../utils/roomLink';

export { phoneLinkNotice } from '../utils/roomLink';
export type { RoomLink, RoomLinkSocket } from '../utils/roomLink';

export function useRoomLink(socket: RoomLinkSocket, enabled: boolean, graceMs = 2000): RoomLink {
  const [link, setLink] = useState<RoomLink>(ROOM_LINK_UP);
  useEffect(() => {
    setLink(ROOM_LINK_UP);
    if (!enabled) return;
    return watchRoomLink(socket, setLink, { graceMs });
  }, [socket, enabled, graceMs]);
  return link;
}
