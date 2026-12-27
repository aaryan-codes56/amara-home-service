import { Link, useParams, useSearchParams } from 'react-router-dom';
import Avatar from '../ui/Avatar';
import DateStrip from '../ui/DateStrip';
import DayBar, { DayAxis, DayKey } from '../ui/DayBar';
import { Loading, Problem } from '../ui/Feedback';
import { Rating } from '../ui/Rating';
import { toQuery } from '../lib/api';
import { formatDuration, formatPrice, formatTime, isDate, plural, upcomingDays } from '../lib/format';
import { useApi } from '../lib/useApi';

export default function Service() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const city = params.get('city') ?? '';
  const sort = params.get('sort') ?? 'rating';
  const date = isDate(params.get('date')) ? params.get('date') : upcomingDays(2)[1].value;

  const meta = useApi('/meta');
  const service = useApi(`/services/${slug}`);
  const providers = useApi(`/services/${slug}/providers${toQuery({ city, date, sort })}`);
  const update = (key, value) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });

  if (service.error) return <Problem error={service.error} onRetry={service.reload} />;
  if (!service.data) return <Loading />;
  const { name, description, durationMin, category } = service.data;

  return (
    <div className="wrap page">
      <div className="service-head">
        <img src={`/photos/${category}.webp`} alt="" width="800" height="600" />
        <div>
          <h1>{name}</h1>
          <p>{description} Takes about {formatDuration(durationMin)}.</p>
        </div>
      </div>

      <div className="filters">
        <label>City
          <select value={city} onChange={(e) => update('city', e.target.value)}>
            <option value="">All cities</option>
            {meta.data?.cities.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Sort by
          <select value={sort} onChange={(e) => update('sort', e.target.value)}>
            <option value="rating">Highest rated</option>
            <option value="price">Lowest price</option>
            <option value="soonest">Free soonest</option>
          </select>
        </label>
      </div>
      <DateStrip value={date} onChange={(d) => update('date', d)} />

      {providers.error && <Problem error={providers.error} onRetry={providers.reload} />}
      {!providers.data && !providers.error && <Loading />}
      {providers.data?.length === 0 && <p className="notice">No one offers this here yet. Try another city.</p>}
      {providers.data?.length > 0 && (
        <div className="compare" aria-busy={providers.loading}>
          <div className="compare-axis"><DayKey /><DayAxis /></div>
          <ul>
            {providers.data.map((p) => (
              <li key={p.id}>
                <div className="person">
                  <Avatar name={p.name} />
                  <div>
                  <h2><Link to={`/providers/${p.id}${toQuery({ service: slug, date })}`}>{p.name}</Link></h2>
                  <p className="soft">{p.area}, {p.city}</p>
                  <Rating value={p.rating} count={p.reviewCount} />
                  </div>
                </div>
                <div className="compare-day">
                  <DayBar day={p} />
                  <p className="soft">
                    {p.slots.length ? <>First free at {formatTime(p.slots[0])}, {plural(p.slots.length, 'start time')} open</> : p.closed ? 'Not working this day' : 'Fully booked'}
                  </p>
                </div>
                <strong className="compare-price">{formatPrice(p.price)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
