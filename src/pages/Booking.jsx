import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarPlus, MapPin, ReceiptText, RotateCw } from 'lucide-react';
import { STATUS_LABELS } from '../ui/BookingRow';
import { Loading, Problem } from '../ui/Feedback';
import { Rating } from '../ui/Rating';
import { downloadCalendar } from '../lib/calendar';
import { describeEvent } from '../lib/events';
import { formatDay, formatMoment, formatPrice, formatTime } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

export default function Booking() {
  const { id } = useParams();
  const { data: booking, error, reload } = useApi(`/bookings/${id}`, { signedIn: true, refreshEvery: 8_000 });

  if (error && !booking) return <Problem error={error} onRetry={reload} />;
  if (!booking) return <Loading />;
  const isCustomer = booking.role === 'customer';
  const other = isCustomer ? booking.providerName : booking.customerName;
  const active = ['pending', 'accepted'].includes(booking.status);

  return (
    <div className="wrap page booking-page">
      <div className="booking-summary">
        <Link className="back" to={isCustomer ? '/bookings' : '/dashboard'}>{isCustomer ? 'My bookings' : 'My jobs'}</Link>
        <h1>{booking.serviceName}</h1>
        <p><span className={`status ${booking.status}`}>{STATUS_LABELS[booking.status]}</span></p>
        <dl className="facts">
          <div><dt>When</dt><dd>{formatDay(booking.startsAt)}<br />{formatTime(booking.startsAt)} to {formatTime(booking.endsAt)}</dd></div>
          <div><dt>{isCustomer ? 'Provider' : 'Customer'}</dt><dd>{isCustomer ? <Link to={`/providers/${booking.providerId}`}>{other}</Link> : other}</dd></div>
          <div><dt>Price</dt><dd>{formatPrice(booking.price)}</dd></div>
          {booking.address && <div><dt>Address</dt><dd>{booking.address}</dd></div>}
          {booking.phone && <div><dt>Phone</dt><dd><a href={`tel:${booking.phone.replace(/\s/g, '')}`}>{booking.phone}</a></dd></div>}
          {booking.notes && <div><dt>Notes</dt><dd>{booking.notes}</dd></div>}
        </dl>
        {!isCustomer && booking.status === 'pending' && <p className="soft">You will see the address and phone number once you accept.</p>}
        {active && (
          <div className="demo-buttons">
            <button type="button" className="button quiet" onClick={() => downloadCalendar(booking)}><CalendarPlus size={16} aria-hidden="true" /> Add to calendar</button>
            {!isCustomer && booking.address && (
              <a className="button quiet" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.address)}`}>
                <MapPin size={16} aria-hidden="true" /> Open in Maps
              </a>
            )}
          </div>
        )}
        {booking.status === 'completed' && (
          <div className="demo-buttons">
            <Link className="button quiet" to={`/bookings/${id}/receipt`}><ReceiptText size={16} aria-hidden="true" /> Receipt</Link>
            {isCustomer && <Link className="button quiet" to={`/providers/${booking.providerId}?service=${booking.service}`}><RotateCw size={16} aria-hidden="true" /> Book again</Link>}
          </div>
        )}
        {booking.rating && <Review booking={booking} onReplied={reload} />}
      </div>
      <Conversation booking={booking} other={other} onSent={reload} />
    </div>
  );
}

function Review({ booking, onReplied }) {
  const { send, profile } = useSession();
  const [error, setError] = useState(null);

  const reply = async (text) => {
    setError(null);
    try {
      await send(`/provider/bookings/${booking.id}/reply`, { text });
      onReplied();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="booking-review" aria-label="Review">
      <p><strong>Review</strong> <Rating value={booking.rating} /></p>
      {booking.comment && <p>{booking.comment}</p>}
      {booking.reply && <p className="reply"><strong>{booking.providerName} replied</strong> {booking.reply}</p>}
      {booking.canReply && (
        <>
          <p className="soft">Reply once. Everyone who opens your profile can read it.</p>
          <div className="quick" role="group" aria-label="Quick replies">
            {booking.quickReplies.map((text) => <button key={text} type="button" onClick={() => reply(text)}>{text}</button>)}
          </div>
          {!profile?.isDemo && (
            <form onSubmit={(e) => { e.preventDefault(); reply(new FormData(e.currentTarget).get('text')); }}>
              <input name="text" aria-label="Your reply" placeholder="Write your own reply" required maxLength={500} />
              <button className="button">Reply</button>
            </form>
          )}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

function Conversation({ booking, other, onSent }) {
  const { send, profile } = useSession();
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const list = useRef(null);
  const count = booking.events.length;

  useEffect(() => { list.current.scrollTop = list.current.scrollHeight; }, [count]);

  const post = async (message) => {
    setSending(true);
    setError(null);
    try {
      await send(`/bookings/${booking.id}/messages`, { text: message });
      setText('');
      onSent();
    } catch (err) {
      setError(err.message);
    }
    setSending(false);
  };

  return (
    <section className="conversation" aria-label="Updates and messages">
      <h2>Updates and messages</h2>
      <ol ref={list} tabIndex={0} aria-label="History">
        {count === 0 && <li className="event">Requested <time>{formatMoment(booking.createdAt)}</time></li>}
        {booking.events.map((e) => {
          const mine = e.actor === booking.role;
          return e.kind === 'message' ? (
            <li key={e.id} className={`message ${mine ? 'mine' : ''}`}>
              <p><span className="sr-only">{mine ? 'You' : other}: </span>{e.body}</p>
              <time>{formatMoment(e.createdAt)}</time>
            </li>
          ) : (
            <li key={e.id} className="event">{describeEvent(e.kind, mine ? 'You' : other)} <time>{formatMoment(e.createdAt)}</time></li>
          );
        })}
      </ol>
      {booking.canMessage ? (
        <div className="composer">
          <div className="quick" role="group" aria-label="Quick messages">
            {booking.quickMessages.map((m) => (
              <button key={m} type="button" disabled={sending} onClick={() => post(m)}>{m}</button>
            ))}
          </div>
          {!profile?.isDemo && (
            <form onSubmit={(e) => { e.preventDefault(); post(text); }}>
              <input aria-label={`Message ${other}`} placeholder={`Message ${other}`} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
              <button className="button" disabled={sending || !text.trim()}>Send</button>
            </form>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      ) : <p className="soft">Messages are closed for this booking.</p>}
    </section>
  );
}
