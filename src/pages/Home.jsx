import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Avatar from '../ui/Avatar';
import DayBar, { DayAxis, DayKey } from '../ui/DayBar';
import DemoButtons from '../ui/DemoButtons';
import { Problem } from '../ui/Feedback';
import { Rating } from '../ui/Rating';
import { toQuery } from '../lib/api';
import { formatDuration, formatPrice, plural, upcomingDays } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

const COMMON_JOBS = [
  'ac-foam-service', 'tap-repair', 'fan-repair', 'home-deep-cleaning', 'washing-machine-repair',
  'curtain-rod', 'pest-control', 'mens-haircut', 'geyser-repair', 'pedicure',
];

const STEPS = [
  ['Compare', 'Pick a job and a date. Every provider in your city is listed with their price, rating and free hours.'],
  ['Request a time', 'Choose a free slot and send the request. It is held for you while the provider answers.'],
  ['Get it done', 'Message each other on the booking page. Pay the provider after the job, then leave a review.'],
];

const FOR_PROVIDERS = [
  ['Your prices', 'Set your own price for each job, and change it whenever you like.'],
  ['Your hours', 'Choose your working hours and block the days you are away.'],
  ['Your decision', 'Accept or decline each request. Nothing is confirmed without you.'],
  ['Your numbers', 'See what you earned each month, and which jobs brought it in.'],
];

const QUESTIONS = [
  ['How do I pay?', 'You pay the provider directly once the job is done. Amara does not take payments or card details.'],
  ['Can the price change after I book?', 'No. The price you see is saved with your booking, even if the provider changes their rates later.'],
  ['Can I move or cancel a booking?', 'Yes, at any time before it starts. If you move it, the provider confirms the new time.'],
  ['Who sees my address and phone number?', 'Only the provider you booked, and only after they accept. Both are hidden from them again once the job is done.'],
  ['Who can leave a review?', 'Only the customer of a completed job can leave a review, and only once per job.'],
];

export default function Home() {
  const navigate = useNavigate();
  const { signedIn } = useSession();
  const days = upcomingDays(14);
  const [service, setService] = useState('tap-repair');
  const [city, setCity] = useState('Bengaluru');
  const [date, setDate] = useState(days[1].value);

  const meta = useApi('/meta');
  const services = useApi('/services');
  const local = useApi(`/services${toQuery({ city })}`);
  const query = toQuery({ city, date });
  const providers = useApi(`/services/${service}/providers${query}`);
  const error = meta.error ?? services.error;
  const inCategory = (slug) => services.data?.filter((s) => s.category === slug) ?? [];
  const stats = meta.data?.stats;
  const commonJobs = COMMON_JOBS.map((slug) => local.data?.find((s) => s.slug === slug)).filter((s) => s?.providerCount);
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

          <ul className="hero-facts">
            {stats && <>
              <li><strong>{stats.providers}</strong> providers</li>
              <li><strong>{stats.services}</strong> services</li>
              <li><strong>{meta.data.cities.length}</strong> cities</li>
              {stats.reviews > 0 && <li><strong>{stats.rating}</strong> average from {plural(stats.reviews, 'review')}</li>}
            </>}
          </ul>
        </div>
      </section>

      <section className="wrap section">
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
        {providers.data?.length > 3 && (
          <Link className="board-more" to={`/services/${service}${query}`}>See all {providers.data.length} providers in {city}</Link>
        )}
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
        <div className="section-head"><h2>What common jobs cost in {city}</h2><Link to={`/services${toQuery({ city })}`}>All prices</Link></div>
        <ul className="jobs">
          {commonJobs.map((s) => (
            <li key={s.slug}>
              <Link to={`/services/${s.slug}${query}`}>
                <span><strong>{s.name}</strong><small>{formatDuration(s.durationMin)}, {plural(s.providerCount, 'provider')}</small></span>
                <span>From <strong>{formatPrice(s.fromPrice)}</strong></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap section">
        <h2>How booking works</h2>
        <ol className="steps">
          {STEPS.map(([title, text], i) => (
            <li key={title}><span aria-hidden="true">{i + 1}</span><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ol>
      </section>

      <section className="offer">
        <div className="wrap">
          <img src="/photos/earnings.webp" alt="A provider’s earnings page, with a bar for each of the last six months" width="1088" height="700" loading="lazy" />
          <div>
            <h2>Run your own day as a provider</h2>
            <dl>
              {FOR_PROVIDERS.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}
            </dl>
            <Link className="button" to="/join">Offer your services</Link>
          </div>
        </div>
      </section>

      <section className="wrap section questions">
        <div>
          <h2>Good to know</h2>
          <p>Something else on your mind? <Link to="/contact">Send a message</Link>.</p>
        </div>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} name="questions"><summary>{question}</summary><p>{answer}</p></details>
          ))}
        </div>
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
