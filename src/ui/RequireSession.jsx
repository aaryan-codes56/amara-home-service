import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../lib/session-context';
import { Loading } from './Feedback';

export default function RequireSession({ children }) {
  const { ready, signedIn } = useSession();
  const { pathname, search } = useLocation();
  if (!ready) return <Loading />;
  if (!signedIn) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  return children;
}
