import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-row">
        <p>© {new Date().getFullYear()} Amara. Designed and built by Aaryan Krishna.</p>
        <nav aria-label="Footer">
          <Link to="/join">Offer your services</Link>
          <Link to="/contact">Contact</Link>
          <a href="https://github.com/aaryan-codes56/amara-home-service">Source code</a>
        </nav>
      </div>
    </footer>
  );
}
