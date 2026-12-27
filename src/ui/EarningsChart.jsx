import { useState } from 'react';
import { formatMonth, formatPrice, plural } from '../lib/format';

/** Rounds up to a clean top value, so the three gridlines are easy numbers. */
function niceMax(value) {
  if (value <= 0) return 100;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= value);
}

export default function EarningsChart({ months }) {
  const [active, setActive] = useState(null);
  const top = niceMax(Math.max(...months.map((m) => m.earned)));
  const shown = months.find((m) => m.month === active);

  return (
    <figure className="chart">
      <figcaption>
        <strong>Earnings by month</strong>
        <span className="soft">{shown ? `${formatMonth(shown.month, 'long')}: ${formatPrice(shown.earned)} from ${plural(shown.jobs, 'job')}` : 'Completed jobs, last six months'}</span>
      </figcaption>
      <div className="plot">
        {[top, top / 2, 0].map((value) => (
          <div key={value} className="gridline" style={{ bottom: `${(value / top) * 100}%` }}><span>{formatPrice(value)}</span></div>
        ))}
        <div className="columns">
          {months.map((m, i) => (
            <button
              key={m.month} type="button" className={active && active !== m.month ? 'dim' : ''}
              aria-label={`${formatMonth(m.month, 'long')}: ${formatPrice(m.earned)} from ${plural(m.jobs, 'job')}`}
              onPointerEnter={() => setActive(m.month)} onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(m.month)} onBlur={() => setActive(null)}
            >
              <span className="column" style={{ height: `${(m.earned / top) * 100}%` }}>
                {(i === months.length - 1 || active === m.month) && <span className="cap">{formatPrice(m.earned)}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="months" aria-hidden="true">{months.map((m) => <span key={m.month}>{formatMonth(m.month, 'short')}</span>)}</div>
    </figure>
  );
}
