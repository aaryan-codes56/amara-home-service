import { useState } from 'react';
import { Link } from 'react-router-dom';
import BookingRow from '../ui/BookingRow';
import Dialog from '../ui/Dialog';
import { Loading, Problem } from '../ui/Feedback';
import { Rating } from '../ui/Rating';
import { formatDay, formatPrice, formatTime, plural } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

const FIRST_JOBS = 6;
const DONE = { accept: 'Accepted. The address and number are now in your jobs.', decline: 'Request declined.', complete: 'Marked as completed.', cancel: 'Job cancelled.' };

export default function Dashboard() {
  const { send, profile } = useSession();
  const { data, error, reload } = useApi('/provider/bookings', { signedIn: true });
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState('');
  const [cancelling, setCancelling] = useState(null);
  const [showAll, setShowAll] = useState(false);

  if (error?.status === 403) {
    return <div className="wrap page"><h1>My jobs</h1><p>You do not have a provider profile yet.</p><Link className="button" to="/join">Offer your services</Link></div>;
  }
  if (error) return <Problem error={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const act = async (id, action) => {
    setBusyId(id);
    setCancelling(null);
    try {
      await send(`/provider/bookings/${id}/${action}`);
      setMessage(DONE[action]);
    } catch (err) {
      setMessage(err.message);
    }
    setBusyId(null);
    reload();
  };
  const button = (b, action, label, style = 'quiet') => (
    <button type="button" className={`button ${style}`} disabled={busyId === b.id} onClick={() => act(b.id, action)}>{label}</button>
  );

  const now = new Date();
  const soonestFirst = data.toReversed();
  const requests = soonestFirst.filter((b) => b.status === 'pending' && new Date(b.startsAt) > now);
  const jobs = soonestFirst.filter((b) => b.status === 'accepted');
  const completed = data.filter((b) => b.status === 'completed');
  const earned = completed.reduce((sum, b) => sum + b.price, 0);

  return (
    <div className="wrap page">
      <h1>My jobs</h1>
      <p>
        {plural(completed.length, 'job')} completed, {formatPrice(earned)} earned.{' '}
        {profile?.providerId && <Link to={`/providers/${profile.providerId}`}>See your public profile</Link>}
      </p>
      <p className="toast" role="status">{message}</p>

      <h2>Waiting for your reply</h2>
      {requests.length === 0 && <p>No new requests. They show up here as soon as a customer picks a time.</p>}
      <ul className="bookings">
        {requests.map((b) => (
          <BookingRow key={b.id} booking={b} who={b.customer}>
            {button(b, 'accept', 'Accept', '')}
            {button(b, 'decline', 'Decline')}
          </BookingRow>
        ))}
      </ul>

      <h2>Accepted jobs</h2>
      {jobs.length === 0 && <p>Nothing scheduled.</p>}
      <ul className="bookings">
        {(showAll ? jobs : jobs.slice(0, FIRST_JOBS)).map((b) => (
          <BookingRow key={b.id} booking={b} who={b.customer}>
            {new Date(b.startsAt) <= now ? button(b, 'complete', 'Mark as completed', '') : (
              <button type="button" className="button quiet" disabled={busyId === b.id} onClick={() => setCancelling(b)}>Cancel job</button>
            )}
          </BookingRow>
        ))}
      </ul>
      {!showAll && jobs.length > FIRST_JOBS && (
        <button type="button" className="button quiet" onClick={() => setShowAll(true)}>Show all {jobs.length} jobs</button>
      )}

      {completed.length > 0 && <h2>Completed</h2>}
      <ul className="bookings">
        {completed.slice(0, 10).map((b) => (
          <BookingRow key={b.id} booking={b} who={b.customer}>{b.rating && <Rating value={b.rating} />}</BookingRow>
        ))}
      </ul>

      {cancelling && (
        <Dialog title="Cancel this job?" onClose={() => setCancelling(null)}>
          <p>{cancelling.serviceName} for {cancelling.customer}, {formatDay(cancelling.startsAt)} at {formatTime(cancelling.startsAt)}. They will need to find someone else.</p>
          <div className="dialog-actions">
            <button type="button" className="button quiet" onClick={() => setCancelling(null)}>Keep job</button>
            {button(cancelling, 'cancel', 'Cancel job', 'danger')}
          </div>
        </Dialog>
      )}
    </div>
  );
}
