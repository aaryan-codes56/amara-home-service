import { formatDuration } from '../lib/format';

/** `prices` maps a service to its price text, and holds only the services that are ticked. */
export default function PriceList({ services, prices, onChange }) {
  const toggle = (slug) => {
    const { [slug]: current, ...rest } = prices;
    onChange(current === undefined ? { ...rest, [slug]: '' } : rest);
  };
  return (
    <fieldset className="price-list">
      <legend>What you do, and your price in rupees</legend>
      {services.map((s) => (
        <div key={s.slug}>
          <label><input type="checkbox" checked={s.slug in prices} onChange={() => toggle(s.slug)} /> {s.name} <span className="soft">{formatDuration(s.durationMin)}</span></label>
          {s.slug in prices && (
            <input type="number" min="1" max="100000" required aria-label={`Price for ${s.name}`} placeholder="Price"
              value={prices[s.slug]} onChange={(e) => onChange({ ...prices, [s.slug]: e.target.value })} />
          )}
        </div>
      ))}
    </fieldset>
  );
}
