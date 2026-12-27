import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { CalendarDays, ChevronDown, Heart, LogOut, Menu, Search, SlidersHorizontal, TrendingUp, Wrench, X } from 'lucide-react';
import { CATEGORY_ICONS } from '../lib/category-icons';
import { initials } from '../lib/format';
import { useSession } from '../lib/session-context';
import { useApi } from '../lib/useApi';
import Avatar from './Avatar';
import NotificationBell from './NotificationBell';
import Popover from './Popover';
import SearchDialog from './SearchDialog';

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.userAgent);
const SHORTCUT = IS_MAC ? '⌘K' : 'Ctrl K';

export default function Header() {
  const { signedIn, profile } = useSession();
  const { data: meta } = useApi('/meta');
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const isProvider = Boolean(profile?.providerId);
  const isCustomer = signedIn && !(isProvider && profile.isDemo);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key.toLowerCase() !== 'k' || !(IS_MAC ? event.metaKey : event.ctrlKey)) return;
      event.preventDefault();
      setSearching(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="site-header">
      <div className="wrap header-row">
        <Link to="/" className="logo" onClick={() => window.scrollTo({ top: 0 })}><img src="/logo-white.webp" alt="Amara home" width="130" height="39" /></Link>

        <nav id="site-nav" aria-label="Main" className={open ? 'is-open' : ''} onClick={(e) => e.target.closest('a') && setOpen(false)}>
          <Popover buttonClass="nav-item" panelClass="services-panel" trigger={<>Services <ChevronDown size={14} strokeWidth={2} aria-hidden="true" /></>}>
            <ul>
              {meta?.categories.map((c) => {
                const Icon = CATEGORY_ICONS[c.slug] ?? Wrench;
                return <li key={c.slug}><Link to={`/services?category=${c.slug}`}><Icon size={17} strokeWidth={1.6} aria-hidden="true" />{c.name}</Link></li>;
              })}
            </ul>
            <Link className="panel-foot" to="/services">See all services</Link>
          </Popover>
          {isCustomer && <NavLink className="nav-item" to="/bookings">My bookings</NavLink>}
          {isProvider && <NavLink className="nav-item" to="/dashboard">My jobs</NavLink>}
          <NavLink className="nav-item" to="/about">About</NavLink>
          {!isProvider && <NavLink className="nav-item" to="/join">For providers</NavLink>}
        </nav>

        <div className="header-tools">
          <button type="button" className="search-button" aria-label={`Search services or providers ${SHORTCUT}`} onClick={() => setSearching(true)}>
            <Search size={16} strokeWidth={1.9} aria-hidden="true" /><span aria-hidden="true">Search services or providers</span><kbd aria-hidden="true">{SHORTCUT}</kbd>
          </button>
          {signedIn ? (
            <>
              {profile?.isDemo && <span className="demo-chip">Demo</span>}
              <NotificationBell key={profile?.providerId} />
              <AccountMenu isCustomer={isCustomer} isProvider={isProvider} />
            </>
          ) : (
            <>
              <Link to="/login" className="nav-item">Log in</Link>
              <Link to="/signup" className="button small">Sign up</Link>
            </>
          )}
          <button type="button" className="icon-button menu-button" aria-label="Menu" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>
            {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {searching && <SearchDialog categories={meta?.categories ?? []} onClose={() => setSearching(false)} />}
    </header>
  );
}

function AccountMenu({ isCustomer, isProvider }) {
  const { profile, signOut } = useSession();
  const navigate = useNavigate();
  const name = profile?.name ?? 'Account';
  const item = (to, Icon, label) => <li><Link to={to}><Icon size={16} strokeWidth={1.7} aria-hidden="true" />{label}</Link></li>;

  return (
    <Popover label={`${initials(name)}, account menu`} buttonClass="account-button" panelClass="account-panel" trigger={<Avatar name={name} />}>
      <p className="account-name"><strong>{name}</strong>{profile?.isDemo && <span className="soft">Shared demo account</span>}</p>
      <ul>
        {isCustomer && item('/bookings', CalendarDays, 'My bookings')}
        {isCustomer && item('/saved', Heart, 'Saved providers')}
        {isProvider && item('/dashboard', Wrench, 'My jobs')}
        {isProvider && item('/dashboard/earnings', TrendingUp, 'Earnings')}
        {isProvider && item('/dashboard/settings', SlidersHorizontal, 'Profile and hours')}
        <li><button type="button" data-close onClick={async () => { await signOut(); navigate('/'); }}><LogOut size={16} strokeWidth={1.7} aria-hidden="true" />Log out</button></li>
      </ul>
    </Popover>
  );
}
