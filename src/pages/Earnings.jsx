import CountUp from '../ui/CountUp';
import EarningsChart from '../ui/EarningsChart';
import { Loading, Problem } from '../ui/Feedback';
import ProviderNav from '../ui/ProviderNav';
import { formatMonth, formatPrice, plural } from '../lib/format';
import { useApi } from '../lib/useApi';

export default function Earnings() {
  const { data, error, reload } = useApi('/provider/insights', { signedIn: true });
  if (error) return <Problem error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const best = Math.max(1, ...data.services.map((s) => s.earned));

  return (
    <div className="wrap page">
      <h1>Earnings</h1>
      <ProviderNav />
      <dl className="stats">
        <div><dt>Earned in total</dt><dd><CountUp value={data.earned} format={formatPrice} /></dd><dd className="soft">{plural(data.completed, 'completed job')}</dd></div>
        <div><dt>Booked ahead</dt><dd><CountUp value={data.bookedAhead} format={formatPrice} /></dd><dd className="soft">{plural(data.upcoming, 'accepted job')}</dd></div>
        <div><dt>Repeat customers</dt><dd><CountUp value={data.repeatCustomers} /></dd><dd className="soft">Two or more jobs with you</dd></div>
      </dl>
      <div className="earnings">
        <div>
          <EarningsChart months={data.months} />
          <details>
            <summary>Show as a table</summary>
            <table>
              <thead><tr><th scope="col">Month</th><th scope="col">Jobs</th><th scope="col">Earned</th></tr></thead>
              <tbody>{data.months.map((m) => <tr key={m.month}><th scope="row">{formatMonth(m.month, 'long')}</th><td>{m.jobs}</td><td>{formatPrice(m.earned)}</td></tr>)}</tbody>
            </table>
          </details>
        </div>
        <section>
          <h2>What earns the most</h2>
          {data.services.length === 0 && <p className="soft">Complete a job to see this.</p>}
          <ul className="ranking">
            {data.services.map((s) => (
              <li key={s.name}>
                <p><span>{s.name}</span><strong>{formatPrice(s.earned)}</strong></p>
                <div><span style={{ width: `${(s.earned / best) * 100}%` }} /></div>
                <p className="soft">{plural(s.jobs, 'job')}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
