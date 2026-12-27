import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Avatar from '../ui/Avatar';
import { Loading, Problem } from '../ui/Feedback';
import { Rating } from '../ui/Rating';
import SaveButton from '../ui/SaveButton';
import SlotPicker from '../ui/SlotPicker';
import { formatDay, formatDuration, formatHour, formatPrice, formatTime, isDate, plural, upcomingDays, WEEKDAYS } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

export default function Provider() {
  const { id } = useParams();
  const { data: provider, error, reload } = useApi(`/providers/${id}`);
  if (error) return <Problem error={error} onRetry={reload} />;
  if (!provider) return <Loading />;

  return (
    <div className="wrap page provider">
      <div className="provider-intro">
        <div className="person">
          <Avatar name={provider.name} large />
          <div>
            <h1>{provider.name}</h1>
            <p className="soft">{provider.area}, {provider.city}</p>
            <Rating value={provider.rating} count={provider.reviewCount} />
          </div>
          <SaveButton key={provider.id} providerId={provider.id} />
        </div>
        <p className="bio">{provider.bio}</p>
        <dl className="facts">
          <div><dt>Experience</dt><dd>{plural(provider.years, 'year')}</dd></div>
          <div><dt>Jobs on Amara</dt><dd>{provider.jobsDone}</dd></div>
          <div><dt>Works</dt><dd>{formatHour(provider.workStart)} to {formatHour(provider.workEnd)}{provider.dayOff != null && `, off on ${WEEKDAYS[provider.dayOff]}`}</dd></div>
        </dl>
      </div>
      <BookingPanel provider={provider} />
      <div className="provider-reviews">
        <h2>Reviews</h2>
        {provider.reviews.length === 0 && <p>No reviews yet. They appear after a completed job.</p>}
        <ul className="reviews">
          {provider.reviews.map((r) => (
            <li key={r.createdAt + r.author}>
              <p className="review-head"><strong>{r.author}</strong><span className="soft">{r.service}</span><Rating value={r.rating} /></p>
              {r.comment && <p>{r.comment}</p>}
              {r.reply && <p className="reply"><strong>{provider.name} replied</strong> {r.reply}</p>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function BookingPanel({ provider }) {
  const { signedIn, profile, send } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Choices live in the address, so logging in halfway does not lose them.
  const [params, setParams] = useSearchParams();
  const service = provider.services.find((s) => s.slug === params.get('service')) ?? provider.services[0];
  const slot = params.get('slot');
  const date = isDate(params.get('date')) ? params.get('date') : upcomingDays(2)[1].value;
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  const choose = (changes) => {
    setError(null);
    setParams((old) => {
      const next = new URLSearchParams(old);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value); else next.delete(key);
      }
      return next;
    }, { replace: true, preventScrollReset: true });
  };

  if (profile?.providerId === provider.id) {
    return <aside className="booking-panel"><h2>This is your profile</h2><p>Customers book you from here.</p></aside>;
  }

  const submit = async (event) => {
    event.preventDefault();
    if (!signedIn) {
      navigate(`/login?next=${encodeURIComponent(`${pathname}?${params}`)}`);
      return;
    }
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError(null);
    try {
      await send('/bookings', {
        providerId: provider.id, service: service.slug, startsAt: slot,
        address: form.get('address') ?? '', phone: form.get('phone') ?? '', notes: form.get('notes') ?? '',
      });
      navigate('/bookings', { state: { message: `Request sent to ${provider.name}. We will notify you when they reply.` } });
    } catch (err) {
      setError(err.message);
      setSaving(false);
      if (err.status === 409) { // Someone else got there first, so show the day as it is now.
        setParams((old) => { const next = new URLSearchParams(old); next.delete('slot'); return next; }, { replace: true });
        setVersion((v) => v + 1);
      }
    }
  };

  return (
    <form className="booking-panel" onSubmit={submit}>
      <h2>Request a time</h2>
      <label>Service
        <select value={service.slug} onChange={(e) => choose({ service: e.target.value, slot: null })}>
          {provider.services.map((s) => <option key={s.slug} value={s.slug}>{s.name}, {formatPrice(s.price)}</option>)}
        </select>
      </label>
      <SlotPicker
        providerId={provider.id} service={service.slug} durationMin={service.durationMin}
        date={date} slot={slot} version={version}
        onDate={(d) => choose({ date: d, slot: null })} onSlot={(s) => choose({ slot: s, date })}
      />
      {error && <p className="error" role="alert">{error}</p>}
      {slot && (
        <>
          {signedIn && !profile?.isDemo && (
            <>
              <label>Address <input name="address" autoComplete="street-address" required minLength={8} maxLength={200} /></label>
              <label>Mobile number <input name="phone" type="tel" autoComplete="tel" required /></label>
              <label>Notes for the provider (optional) <textarea name="notes" rows="2" maxLength={300} /></label>
              <p className="soft">Your address and number are shared only if {provider.name} accepts.</p>
            </>
          )}
          {profile?.isDemo && <p className="soft">Demo bookings use a sample address and phone number.</p>}
          <div className="booking-total">
            <p>{formatDay(slot)}, {formatTime(slot)}<br /><span className="soft">{formatDuration(service.durationMin)}, pay after the job</span></p>
            <strong>{formatPrice(service.price)}</strong>
          </div>
          <button className="button wide" disabled={saving}>{signedIn ? (saving ? 'Sending request…' : 'Send request') : 'Log in to send request'}</button>
        </>
      )}
    </form>
  );
}
