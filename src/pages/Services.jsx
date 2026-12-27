import { useDeferredValue, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loading, Problem } from '../ui/Feedback';
import ServiceGroup from '../ui/ServiceGroup';
import { toQuery } from '../lib/api';
import { useApi } from '../lib/useApi';

export default function Services() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const city = params.get('city') ?? '';
  const [q, setQ] = useState(params.get('q') ?? '');
  const search = useDeferredValue(q);

  const meta = useApi('/meta');
  const services = useApi(`/services${toQuery({ q: search, category, city })}`);

  const update = (key, value) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });

  const clear = () => { setQ(''); setParams({}, { replace: true }); };

  return (
    <div className="wrap page">
      <h1>Services</h1>
      <div className="filters">
        <label className="grow">Search
          <input type="search" value={q} placeholder="Tap, haircut, painting" onChange={(e) => { setQ(e.target.value); update('q', e.target.value); }} />
        </label>
        <label>Type of work
          <select value={category} onChange={(e) => update('category', e.target.value)}>
            <option value="">All types</option>
            {meta.data?.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </label>
        <label>City
          <select value={city} onChange={(e) => update('city', e.target.value)}>
            <option value="">All cities</option>
            {meta.data?.cities.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>

      {services.error && <Problem error={services.error} onRetry={services.reload} />}
      {!services.data && !services.error && <Loading />}
      {services.data?.length === 0 && (
        <div className="notice">
          <p>No service matches that.</p>
          <button type="button" className="button quiet" onClick={clear}>Clear filters</button>
        </div>
      )}
      {meta.data?.categories.map((c) => {
        const list = services.data?.filter((s) => s.category === c.slug) ?? [];
        return list.length > 0 && <ServiceGroup key={c.slug} category={c} services={list} city={city} />;
      })}
    </div>
  );
}
