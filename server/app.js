import express, { Router } from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { accountRoutes } from './routes/account.js';
import { bookingRoutes } from './routes/bookings.js';
import { catalogueRoutes } from './routes/catalogue.js';
import { favouriteRoutes } from './routes/favourites.js';
import { messageRoutes } from './routes/messages.js';
import { providerRoutes } from './routes/provider.js';
import { notFound } from './errors.js';

/** Builds the app from its dependencies, so tests can pass their own database and keys. */
export function createApp({ db, auth, csp = false, requestsPerMinute = 300 }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: csp }));

  const api = Router();
  api.use(rateLimit({
    windowMs: 60_000, limit: requestsPerMinute, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many requests. Wait a minute and try again.' },
  }));
  api.use(express.json({ limit: '20kb' }));
  api.get('/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ ok: true });
  });
  api.use(catalogueRoutes({ db }));
  api.use(accountRoutes({ db, auth }));
  api.use(bookingRoutes({ db, auth }));
  api.use(messageRoutes({ db, auth }));
  api.use(favouriteRoutes({ db, auth }));
  api.use(providerRoutes({ db, auth }));
  api.use(() => { throw notFound('Not found.'); });
  api.use((err, _req, res, _next) => {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on our side. Try again.' : err.message });
  });

  app.use('/api', api);
  return app;
}
