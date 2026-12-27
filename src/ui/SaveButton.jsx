import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';

export default function SaveButton({ providerId }) {
  const { signedIn, send } = useSession();
  const { data } = useApi(signedIn ? '/favourites' : null, { signedIn: true });
  const [choice, setChoice] = useState(null); // what was clicked, until the list is loaded again
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const saved = choice ?? Boolean(data?.some((p) => p.id === providerId));

  const toggle = async () => {
    if (!signedIn) {
      navigate(`/login?next=${encodeURIComponent(pathname + search)}`);
      return;
    }
    setChoice(!saved);
    try {
      await send(`/favourites/${providerId}`, undefined, saved ? 'DELETE' : 'PUT');
    } catch {
      setChoice(saved);
    }
  };

  return (
    <button type="button" className="button quiet save" aria-pressed={saved} onClick={toggle}>
      <Heart size={16} strokeWidth={2} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /> {saved ? 'Saved' : 'Save'}
    </button>
  );
}
