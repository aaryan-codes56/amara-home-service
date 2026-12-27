import { useState } from 'react';
import { X } from 'lucide-react';
import { Loading, Problem } from '../ui/Feedback';
import PriceList from '../ui/PriceList';
import ProviderNav from '../ui/ProviderNav';
import { formatDate, formatHour, upcomingDays, WEEKDAYS } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export default function Settings() {
  const profile = useApi('/provider/profile', { signedIn: true });
  const services = useApi('/services');
  const failed = profile.error ?? services.error;
  if (failed) return <Problem error={failed} onRetry={() => { profile.reload(); services.reload(); }} />;
  if (!profile.data || !services.data) return <Loading />;
  return <SettingsForm saved={profile.data} services={services.data} />;
}

function SettingsForm({ saved, services }) {
  const { send, profile } = useSession();
  const [prices, setPrices] = useState(() => Object.fromEntries(saved.services.map((s) => [s.slug, String(s.price)])));
  const today = upcomingDays(1)[0].value;
  const [timeOff, setTimeOff] = useState(saved.timeOff.filter((d) => d >= today));
  const [newDate, setNewDate] = useState('');
  const [state, setState] = useState({ saving: false, error: null, done: false });
  const locked = Boolean(profile?.isDemo);

  const addDate = () => {
    if (newDate && !timeOff.includes(newDate)) setTimeOff([...timeOff, newDate].toSorted());
    setNewDate('');
  };

  const submit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState({ saving: true, error: null, done: false });
    try {
      await send('/provider/profile', {
        ...(!locked && { name: form.get('name'), area: form.get('area'), bio: form.get('bio'), years: Number(form.get('years')) }),
        workStart: Number(form.get('workStart')), workEnd: Number(form.get('workEnd')),
        dayOff: form.get('dayOff') === '' ? null : Number(form.get('dayOff')),
        timeOff,
        services: Object.entries(prices).map(([slug, price]) => ({ slug, price: Number(price) })),
      }, 'PUT');
      setState({ saving: false, error: null, done: true });
    } catch (err) {
      setState({ saving: false, error: err.message, done: false });
    }
  };

  return (
    <div className="wrap page">
      <h1>Profile and hours</h1>
      <ProviderNav />
      <form className="form settings" onSubmit={submit} onChange={() => state.done && setState({ ...state, done: false })}>
        <section>
          <h2>Working hours</h2>
          <p className="soft">Changes apply to new bookings. Jobs you already have stay as they are.</p>
          <div className="form-row">
            <label>From <select name="workStart" defaultValue={saved.workStart}>{range(8, 19).map((h) => <option key={h} value={h}>{formatHour(h)}</option>)}</select></label>
            <label>To <select name="workEnd" defaultValue={saved.workEnd}>{range(9, 20).map((h) => <option key={h} value={h}>{formatHour(h)}</option>)}</select></label>
            <label>Weekly day off <select name="dayOff" defaultValue={saved.dayOff ?? ''}><option value="">None</option>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
          </div>
          <div className="time-off">
            <label>Block a date <input type="date" min={today} value={newDate} onChange={(e) => setNewDate(e.target.value)} /></label>
            <button type="button" className="button quiet" disabled={!newDate || newDate < today} onClick={addDate}>Block date</button>
          </div>
          {timeOff.length > 0 && (
            <ul className="chips" aria-label="Blocked dates">
              {timeOff.map((d) => (
                <li key={d}>{formatDate(d)}
                  <button type="button" aria-label={`Unblock ${formatDate(d)}`} onClick={() => setTimeOff(timeOff.filter((x) => x !== d))}><X size={14} aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <PriceList services={services} prices={prices} onChange={setPrices} />
        </section>
        <section>
          <h2>Public profile</h2>
          {locked && <p className="soft">The demo profile text cannot be changed.</p>}
          <fieldset disabled={locked} className="form">
            <label>Name customers see <input name="name" defaultValue={saved.name} required minLength={2} maxLength={80} /></label>
            <div className="form-row">
              <label>Area <input name="area" defaultValue={saved.area} required minLength={2} maxLength={80} /></label>
              <label>Years of experience <input name="years" type="number" min="0" max="60" defaultValue={saved.years} required /></label>
            </div>
            <label>About your work <textarea name="bio" rows="3" defaultValue={saved.bio} required minLength={20} maxLength={400} /></label>
          </fieldset>
        </section>
        <div className="save-row">
          <button className="button" disabled={state.saving}>{state.saving ? 'Saving…' : 'Save changes'}</button>
          <p role="status">{state.done && 'Changes saved.'}</p>
          {state.error && <p className="error" role="alert">{state.error}</p>}
        </div>
      </form>
    </div>
  );
}
