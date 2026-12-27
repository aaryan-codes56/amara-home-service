import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session-context';

export default function Header() {
  const { signedIn, profile, signOut } = useSession();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const isProvider = Boolean(profile?.providerId);

  const links = [
    ['/services', 'Services'],
    ...(signedIn && !(isProvider && profile.isDemo) ? [['/bookings', 'My bookings']] : []),
    ...(isProvider ? [['/dashboard', 'My jobs']] : []),
    ['/about', 'About'],
  ];

  return (
    <header className="site-header">
      {profile?.isDemo && (
        <p className="demo-note">
          Demo account, {isProvider ? 'provider' : 'customer'} view
        </p>
      )}
      <div className="wrap header-row">
        <Link to="/" className="logo"><img src="/logo.webp" alt="Amara home" width="130" height="39" /></Link>
        <button type="button" className="menu-button" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>
          Menu
        </button>
        <nav id="site-nav" className={open ? 'is-open' : ''} onClick={() => setOpen(false)}>
          {links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          {signedIn ? (
            <button type="button" className="button quiet" onClick={async () => { await signOut(); navigate('/'); }}>Log out</button>
          ) : (
            <Link to="/login" className="button">Log in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
