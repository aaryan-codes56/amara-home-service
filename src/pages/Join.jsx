import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Loading, Problem } from '../ui/Feedback';
import { formatDuration } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

export default function Join() {
  const { profile, send, refresh, signOut } = useSession();
  const navigate = useNavigate();
  const meta = useApi('/meta');
  const services = useApi('/services');
  const [prices, setPrices] = useState({}); // slug -> price text, present only when picked
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const failed = meta.error ?? services.error;
  if (failed) return <Problem error={failed} onRetry={() => { meta.reload(); services.reload(); }} />;
  if (!profile || !meta.data || !services.data) return <Loading />;
  if (profile.isDemo) {
    return (
      <div className="wrap page"><h1>Offer your services</h1>
        <p>Demo accounts cannot create a profile. Log out of the demo and use your own account.</p>
        <button type="button" className="button" onClick={signOut}>Log out of the demo</button>
      </div>
    );
  }
  if (profile.providerId) return <Navigate to="/dashboard" replace />;

  const toggle = (slug) => setPrices(({ [slug]: current, ...rest }) => (current === undefined ? { ...rest, [slug]: '' } : rest));

  const submit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError(null);
    try {
      await send('/providers', {
        name: form.get('name'), city: form.get('city'), area: form.get('area'), bio: form.get('bio'),
        years: Number(form.get('years')),
        services: Object.entries(prices).map(([slug, price]) => ({ slug, price: Number(price) })),
      });
      refresh();
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form className="wrap page form" onSubmit={submit}>
      <h1>Offer your services</h1>
      <label>Name customers will see <input name="name" defaultValue={profile.name ?? ''} required minLength={2} maxLength={80} /></label>
      <div className="form-row">
        <label>City <select name="city" required>{meta.data.cities.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Area <input name="area" required minLength={2} maxLength={80} /></label>
        <label>Years of experience <input name="years" type="number" min="0" max="60" required /></label>
      </div>
      <label>About your work <textarea name="bio" rows="3" required minLength={20} maxLength={400} /></label>
      <fieldset className="price-list">
        <legend>What you do, and your price in rupees</legend>
        {services.data.map((s) => (
          <div key={s.slug}>
            <label><input type="checkbox" checked={s.slug in prices} onChange={() => toggle(s.slug)} /> {s.name} <span className="soft">{formatDuration(s.durationMin)}</span></label>
            {s.slug in prices && (
              <input type="number" min="1" max="100000" required aria-label={`Price for ${s.name}`} placeholder="Price"
                value={prices[s.slug]} onChange={(e) => setPrices({ ...prices, [s.slug]: e.target.value })} />
            )}
          </div>
        ))}
      </fieldset>
      <p className="soft">You start with working hours of 9 am to 6 pm, every day.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={saving}>{saving ? 'Creating profile…' : 'Create profile'}</button>
    </form>
  );
}
