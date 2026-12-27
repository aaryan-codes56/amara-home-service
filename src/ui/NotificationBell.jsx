import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { describeEvent } from '../lib/events';
import { formatAgo } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';
import Popover from './Popover';

export default function NotificationBell() {
  const { send } = useSession();
  const { data, reload } = useApi('/notifications', { signedIn: true, refreshEvery: 20_000 });
  const unread = data?.unread ?? 0;

  // Marked as seen on closing, so new ones stay highlighted while being read.
  const markSeen = async () => {
    if (!unread) return;
    await send('/notifications/seen').catch(() => {});
    reload();
  };

  return (
    <Popover
      label={unread ? `Notifications, ${unread} new` : 'Notifications'} buttonClass="icon-button" panelClass="bell-panel" onClose={markSeen}
      trigger={<><Bell key={unread} className={unread ? 'ring' : ''} size={17} strokeWidth={1.75} aria-hidden="true" />{unread > 0 && <span key={`badge-${unread}`} className="badge" aria-hidden="true">{unread}</span>}</>}
    >
      <h2>Notifications</h2>
      {!data?.items.length && <p className="soft">Nothing yet. Replies and new requests show up here.</p>}
      <ul>
        {data?.items.map((n) => (
          <li key={n.id} className={n.unread ? 'unread' : ''}>
            <Link to={`/bookings/${n.bookingId}`}>
              <strong>{describeEvent(n.kind, n.from)}</strong>
              {n.body && <span>“{n.body}”</span>}
              <span className="soft">{n.serviceName}, {formatAgo(n.createdAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Popover>
  );
}
