import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import CrashScreen from './ui/CrashScreen';
import Footer from './ui/Footer';
import Header from './ui/Header';
import RequireSession from './ui/RequireSession';
import About from './pages/About';
import Booking from './pages/Booking';
import Bookings from './pages/Bookings';
import Contact from './pages/Contact';
import Dashboard from './pages/Dashboard';
import Earnings from './pages/Earnings';
import Home from './pages/Home';
import Join from './pages/Join';
import { Login, Signup } from './pages/Login';
import NotFound from './pages/NotFound';
import Provider from './pages/Provider';
import Receipt from './pages/Receipt';
import Saved from './pages/Saved';
import Service from './pages/Service';
import Services from './pages/Services';
import Settings from './pages/Settings';

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, and React would treat it as a cleanup function.
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header />
      <main id="main">
        <CrashScreen key={pathname}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/services" element={<Services />} />
            <Route path="/services/:slug" element={<Service />} />
            <Route path="/providers/:id" element={<Provider />} />
            <Route path="/bookings" element={<RequireSession><Bookings /></RequireSession>} />
            <Route path="/dashboard" element={<RequireSession><Dashboard /></RequireSession>} />
            <Route path="/dashboard/earnings" element={<RequireSession><Earnings /></RequireSession>} />
            <Route path="/dashboard/settings" element={<RequireSession><Settings /></RequireSession>} />
            <Route path="/bookings/:id" element={<RequireSession><Booking /></RequireSession>} />
            <Route path="/bookings/:id/receipt" element={<RequireSession><Receipt /></RequireSession>} />
            <Route path="/saved" element={<RequireSession><Saved /></RequireSession>} />
            <Route path="/join" element={<RequireSession><Join /></RequireSession>} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            {/* Clerk adds its own steps under these paths, such as /signup/verify-email-address. */}
            <Route path="/login/*" element={<Login />} />
            <Route path="/signup/*" element={<Signup />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </CrashScreen>
      </main>
      <Footer />
    </>
  );
}
