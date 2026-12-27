import { NavLink } from 'react-router-dom';

export default function ProviderNav() {
  return (
    <nav className="sub-nav" aria-label="Provider pages">
      <NavLink to="/dashboard" end>Jobs</NavLink>
      <NavLink to="/dashboard/earnings">Earnings</NavLink>
      <NavLink to="/dashboard/settings">Profile and hours</NavLink>
    </nav>
  );
}
