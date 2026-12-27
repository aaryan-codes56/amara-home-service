import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Avatar from '../ui/Avatar';
import DayBar, { DayAxis, DayKey } from '../ui/DayBar';
import DemoButtons from '../ui/DemoButtons';
import { Problem } from '../ui/Feedback';
import { Rating } from '../ui/Rating';
import { toQuery } from '../lib/api';
import { formatPrice, plural, upcomingDays } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

export default function Home() {
  const navigate = useNavigate();
  const { signedIn } = useSession();
  const days = upcomingDays(14);
  const [service, setService] = useState('tap-repair');
  const [city, setCity] = useState('Bengaluru');
  const [date, setDate] = useState(days[1].value);

  const meta = useApi('/meta');
  const services = useApi('/services');
  const query = toQuery({ city, date });
  const providers = useApi(`/services/${service}/providers${query}`);
  const error = meta.error ?? services.error;
  const inCategory = (slug) => services.data?.filter((s) => s.category === slug) ?? [];
  const dayPhrase = days.find((d) => d.value === date)?.phrase;

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="hero-top">
            <div>
              <h1>Home services, booked for a time that suits you</h1>
              <p className="lede">Compare prices, ratings and free hours from providers in your city, then request the slot you want.</p>
            </div>
            <img src="/photos/hero.webp" alt="" width="960" height="540" fetchPriority="high" />
          </div>

          <form className="search-bar" onSubmit={(e) => { e.preventDefault(); navigate(`/services/${service}${query}`); }}>
            <label>Service
              <select value={service} onChange={(e) => setService(e.target.value)}>
                {!services.data && <option value={service}>Tap repair</option>}
                {meta.data?.categories.map((c) => (
                  <optgroup key={c.slug} label={c.name}>
                    {inCategory(c.slug).map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>City
              <select value={city} onChange={(e) => setCity(e.target.value)}>
                {(meta.data?.cities ?? [city]).map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Date
              <select value={date} onChange={(e) => setDate(e.target.value)}>
                {days.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </label>
            <button className="button">Compare providers</button>
          </form>

          <div className="board" aria-live="polite" aria-busy={providers.loading}>
            <div className="board-head">
              <h2>Availability {dayPhrase}</h2>
              <DayKey />
            </div>
            {providers.data?.slice(0, 3).map((p) => (
              <Link key={p.id} className="board-row" to={`/providers/${p.id}${toQuery({ service, date })}`}>
                <span className="person"><Avatar name={p.name} /><span><strong>{p.name}</strong><small>{p.area}</small></span></span>
                <DayBar day={p} />
                <Rating value={p.rating} />
                <strong className="amount">{formatPrice(p.price)}</strong>
              </Link>
            ))}
            {providers.data?.length === 0 && <p>No one offers this here yet. Try another city.</p>}
            {providers.error && <p>{providers.error.message}</p>}
            <div className="board-axis"><DayAxis /></div>
          </div>
        </div>
      </section>

      {error && <Problem error={error} onRetry={() => { meta.reload(); services.reload(); }} />}

      <section className="wrap section">
        <div className="section-head"><h2>Browse by category</h2><Link to="/services">All services</Link></div>
        <ul className="categories">
          {meta.data?.categories.map((c) => {
            const list = inCategory(c.slug);
            return (
              <li key={c.slug}>
                <div className="tile"><img src={`/photos/${c.slug}.webp`} alt="" width="800" height="600" loading="lazy" /></div>
                <h3><Link to={`/services?category=${c.slug}`}>{c.name}</Link></h3>
                {list.length > 0 && <p>{plural(list.length, 'service')} from {formatPrice(Math.min(...list.map((s) => s.fromPrice)))}</p>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="wrap section">
        <div className="try">
          <div>
            <h2>Try both sides of a booking</h2>
            <p>Request a time as a customer, then open a second tab and accept it as the provider. No sign-up needed.</p>
          </div>
          {signedIn ? <Link className="button" to="/services">Find a service</Link> : <DemoButtons />}
        </div>
      </section>
    </>
  );
}
