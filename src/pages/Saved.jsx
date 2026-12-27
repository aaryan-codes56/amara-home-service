import { Link } from 'react-router-dom';
import Avatar from '../ui/Avatar';
import { Loading, Problem } from '../ui/Feedback';
import { Rating } from '../ui/Rating';
import SaveButton from '../ui/SaveButton';
import { useApi } from '../lib/useApi';

export default function Saved() {
  const { data, error, reload } = useApi('/favourites', { signedIn: true });
  if (error) return <Problem error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <div className="wrap page">
      <h1>Saved providers</h1>
      {data.length === 0 && <p>Nobody saved yet. Use Save on a provider’s page to find them again quickly. <Link to="/services">Find a service</Link></p>}
      <ul className="saved bookings">
        {data.map((p) => (
          <li key={p.id}>
            <div className="person">
              <Avatar name={p.name} />
              <div>
                <h2><Link to={`/providers/${p.id}`}>{p.name}</Link></h2>
                <p className="soft">{p.area}, {p.city}</p>
                <Rating value={p.rating} count={p.reviewCount} />
              </div>
            </div>
            <p className="soft">{p.services?.join(', ')}</p>
            <SaveButton providerId={p.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}
