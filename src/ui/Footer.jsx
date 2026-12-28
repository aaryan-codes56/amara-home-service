import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-row">
        <p>© {new Date().getFullYear()} Amara. Designed and built by Aaryan Krishna.</p>
        <nav aria-label="Footer">
          <Link to="/join">Offer your services</Link>
          <Link to="/contact">Contact</Link>
        </nav>
      </div>
    </footer>
  );
}
