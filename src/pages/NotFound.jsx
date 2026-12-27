import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="wrap page">
      <h1>This page does not exist</h1>
      <p>The link may be old or mistyped.</p>
      <Link className="button" to="/services">See all services</Link>
    </div>
  );
}
