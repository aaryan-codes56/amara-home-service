import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import BookingRow from '../ui/BookingRow';
import Dialog from '../ui/Dialog';
import { Loading, Problem } from '../ui/Feedback';
import { Rating, RatingInput } from '../ui/Rating';
import SlotPicker from '../ui/SlotPicker';
import { formatDay, formatTime, upcomingDays } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

const isUpcoming = (b) => ['pending', 'accepted'].includes(b.status) && new Date(b.startsAt) > new Date();

export default function Bookings() {
  const { data, error, reload } = useApi('/bookings', { signedIn: true, refreshEvery: 20_000 });
  const { state } = useLocation();
  const [message, setMessage] = useState(state?.message);
  const [open, setOpen] = useState(null); // { type, booking }

  if (error && !data) return <Problem error={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const upcoming = data.filter(isUpcoming).reverse();
  const past = data.filter((b) => !isUpcoming(b));
  const finish = (text) => { setOpen(null); setMessage(text); reload(); };
  const dialog = open && { booking: open.booking, onClose: () => setOpen(null), onDone: finish };

  return (
    <div className="wrap page">
      <h1>My bookings</h1>
      <p className="toast" role="status">{message}</p>
      <h2>Upcoming</h2>
      {upcoming.length === 0 && <p>Nothing booked. <Link to="/services">Find a service</Link></p>}
      <ul className="bookings">
        {upcoming.map((b) => (
          <BookingRow key={b.id} booking={b} who={<Link to={`/providers/${b.providerId}`}>{b.providerName}</Link>}>
            <button type="button" className="button quiet" onClick={() => setOpen({ type: 'move', booking: b })}>Change time</button>
            <button type="button" className="button quiet" onClick={() => setOpen({ type: 'cancel', booking: b })}>Cancel booking</button>
          </BookingRow>
        ))}
      </ul>
      {past.length > 0 && <h2>Earlier</h2>}
      <ul className="bookings">
        {past.map((b) => (
          <BookingRow key={b.id} booking={b} who={<Link to={`/providers/${b.providerId}?service=${b.service}`}>{b.providerName}</Link>}>
            {b.status === 'completed' && (b.rating
              ? <p>You rated this <Rating value={b.rating} /></p>
              : <button type="button" className="button" onClick={() => setOpen({ type: 'review', booking: b })}>Write a review</button>)}
            {b.status !== 'accepted' && <Link className="button quiet" to={`/providers/${b.providerId}?service=${b.service}`}>Book again</Link>}
          </BookingRow>
        ))}
      </ul>
      {open?.type === 'move' && <MoveDialog {...dialog} />}
      {open?.type === 'cancel' && <CancelDialog {...dialog} />}
      {open?.type === 'review' && <ReviewDialog {...dialog} />}
    </div>
  );
}

/** Sends a change and keeps the dialog open with the reason if it fails. */
function useSubmit(path, onDone) {
  const { send } = useSession();
  const [state, setState] = useState({ saving: false, error: null });
  const submit = async (body, message) => {
    setState({ saving: true, error: null });
    try {
      await send(path, body);
      onDone(message);
    } catch (err) {
      setState({ saving: false, error: err.message });
    }
  };
  return { ...state, submit };
}

function Actions({ saving, error, onClose, closeLabel = 'Close', children }) {
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="button quiet" disabled={saving} onClick={onClose}>{closeLabel}</button>
        {children}
      </div>
    </>
  );
}

function CancelDialog({ booking, onClose, onDone }) {
  const { saving, error, submit } = useSubmit(`/bookings/${booking.id}/cancel`, onDone);
  return (
    <Dialog title="Cancel this booking?" onClose={onClose}>
      <p>{booking.serviceName} with {booking.providerName}, {formatDay(booking.startsAt)} at {formatTime(booking.startsAt)}. The time opens up for others.</p>
      <Actions {...{ saving, error, onClose }} closeLabel="Keep booking">
        <button type="button" className="button danger" disabled={saving} onClick={() => submit(undefined, 'Booking cancelled.')}>Cancel booking</button>
      </Actions>
    </Dialog>
  );
}

function MoveDialog({ booking, onClose, onDone }) {
  const [date, setDate] = useState(upcomingDays(2)[1].value);
  const [slot, setSlot] = useState(null);
  const { saving, error, submit } = useSubmit(`/bookings/${booking.id}/reschedule`, onDone);
  const durationMin = (new Date(booking.endsAt) - new Date(booking.startsAt)) / 60_000;
  return (
    <Dialog title="Change time" onClose={onClose}>
      <p>{booking.providerName} will need to accept the new time.</p>
      <SlotPicker
        providerId={booking.providerId} service={booking.service} durationMin={durationMin}
        date={date} slot={slot} onDate={(d) => { setDate(d); setSlot(null); }} onSlot={setSlot}
      />
      <Actions {...{ saving, error, onClose }}>
        <button type="button" className="button" disabled={!slot || saving} onClick={() => submit({ startsAt: slot }, 'New time requested.')}>Change time</button>
      </Actions>
    </Dialog>
  );
}

function ReviewDialog({ booking, onClose, onDone }) {
  const { profile } = useSession();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const { saving, error, submit } = useSubmit(`/bookings/${booking.id}/review`, onDone);
  return (
    <Dialog title={`Review ${booking.providerName}`} onClose={onClose}>
      <RatingInput value={rating} onChange={setRating} />
      {profile?.isDemo ? <p className="soft">Demo reviews are a rating only.</p> : (
        <label>What should others know? (optional)
          <textarea rows="3" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
      )}
      <Actions {...{ saving, error, onClose }}>
        <button type="button" className="button" disabled={!rating || saving} onClick={() => submit({ rating, comment }, 'Review posted.')}>Post review</button>
      </Actions>
    </Dialog>
  );
}
