import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session-context';

export default function DemoButtons({ next }) {
  const { startDemo } = useSession();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const start = async (role) => {
    setBusy(true);
    setError(null);
    try {
      await startDemo(role);
      navigate(role === 'provider' ? '/dashboard' : next ?? '/bookings');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="demo-buttons">
      <button type="button" className="button" disabled={busy} onClick={() => start('customer')}>Try as a customer</button>
      <button type="button" className="button quiet" disabled={busy} onClick={() => start('provider')}>Try as a provider</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
