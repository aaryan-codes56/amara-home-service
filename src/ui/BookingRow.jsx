import { Link } from 'react-router-dom';
import { formatDay, formatPrice, formatTime } from '../lib/format';

// eslint-disable-next-line react-refresh/only-export-components
export const STATUS_LABELS = { pending: 'Waiting for reply', accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled', completed: 'Completed' };

export default function BookingRow({ booking, who, children }) {
  return (
    <li className="booking">
      <div className="booking-when">
        <strong>{formatTime(booking.startsAt)}</strong>
        <span>{formatDay(booking.startsAt)}</span>
      </div>
      <div className="booking-what">
        <h3><Link to={`/bookings/${booking.id}`}>{booking.serviceName}</Link></h3>
        <p>{who}</p>
        {booking.address && <p className="soft">{booking.address}{booking.phone && <><br />{booking.phone}</>}</p>}
        {booking.notes && <p className="soft">Note: {booking.notes}</p>}
      </div>
      <div className="booking-side">
        <span className={`status ${booking.status}`}>{STATUS_LABELS[booking.status]}</span>
        <span>{formatPrice(booking.price)}</span>
      </div>
      {children && <div className="booking-actions">{children}</div>}
    </li>
  );
}
