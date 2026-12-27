import { Link } from 'react-router-dom';
import { toQuery } from '../lib/api';
import { formatDuration, formatPrice } from '../lib/format';

/** One type of work: its photo, and every service in it with the lowest price. */
export default function ServiceGroup({ category, services, city }) {
  return (
    <section className="service-group" aria-labelledby={`group-${category.slug}`}>
      <img src={`/photos/${category.slug}.webp`} alt="" width="800" height="600" loading="lazy" />
      <div>
        <h2 id={`group-${category.slug}`}>{category.name}</h2>
        <ul>
          {services.map((s) => (
            <li key={s.slug}>
              <Link to={`/services/${s.slug}${toQuery({ city })}`}>
                <span><strong>{s.name}</strong><small>{formatDuration(s.durationMin)}</small></span>
                <span>{s.providerCount ? <>From <strong>{formatPrice(s.fromPrice)}</strong></> : 'No providers yet'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
