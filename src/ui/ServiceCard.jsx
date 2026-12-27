import { Link } from 'react-router-dom';
import { toQuery } from '../lib/api';
import { formatDuration, formatPrice } from '../lib/format';

export default function ServiceCard({ service, city, level: Heading = 'h2' }) {
  return (
    <li className="service-card">
      <div className="service-photo"><img src={`/services/${service.slug}.webp`} alt="" width="320" height="320" loading="lazy" /></div>
      <Heading><Link to={`/services/${service.slug}${toQuery({ city })}`}>{service.name}</Link></Heading>
      <p className="service-price">
        <span>{service.providerCount ? <>From <strong>{formatPrice(service.fromPrice)}</strong></> : 'No providers yet'}</span>
        <span>{formatDuration(service.durationMin)}</span>
      </p>
    </li>
  );
}
