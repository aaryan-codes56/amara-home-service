import { Link, useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Loading, Problem } from '../ui/Feedback';
import { formatDay, formatPrice, formatTime } from '../lib/format';
import { useApi } from '../lib/useApi';

export default function Receipt() {
  const { id } = useParams();
  const { data: b, error, reload } = useApi(`/bookings/${id}`, { signedIn: true });
  if (error) return <Problem error={error} onRetry={reload} />;
  if (!b) return <Loading />;
  if (b.status !== 'completed') {
    return <div className="wrap page"><h1>No receipt yet</h1><p>Receipts are ready once a job is completed. <Link to={`/bookings/${id}`}>Back to the booking</Link></p></div>;
  }
  return (
    <div className="wrap page receipt-page">
      <div className="receipt-tools">
        <Link className="back" to={`/bookings/${id}`}>Back to the booking</Link>
        <button type="button" className="button quiet" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Print or save as PDF</button>
      </div>
      <article className="receipt">
        <header>
          <Link to="/"><img src="/logo.webp" alt="Amara home" width="110" height="33" /></Link>
          <div><h1>Receipt</h1><p className="soft">Booking {b.id}</p></div>
        </header>
        <dl className="facts">
          <div><dt>Customer</dt><dd>{b.customerName}</dd></div>
          <div><dt>Provider</dt><dd>{b.providerName}</dd></div>
          <div><dt>Date of work</dt><dd>{formatDay(b.startsAt)}, {formatTime(b.startsAt)} to {formatTime(b.endsAt)}</dd></div>
          {b.address && <div><dt>Address</dt><dd>{b.address}</dd></div>}
        </dl>
        <table>
          <thead><tr><th scope="col">Service</th><th scope="col">Amount</th></tr></thead>
          <tbody><tr><th scope="row">{b.serviceName}</th><td>{formatPrice(b.price)}</td></tr></tbody>
          <tfoot><tr><th scope="row">Total</th><td>{formatPrice(b.price)}</td></tr></tfoot>
        </table>
        <p className="soft">Agreed price for the job, paid directly to the provider.</p>
      </article>
    </div>
  );
}
