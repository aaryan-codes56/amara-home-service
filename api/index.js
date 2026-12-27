// Entry point on Vercel, which serves the built pages itself and sends /api requests here.
// Everywhere else, server/index.js runs the whole app.
import { createApp } from '../server/app.js';
import { clerkIssuer, createAuth } from '../server/auth.js';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';

// Settings from the Vercel dashboard win over this file.
process.loadEnvFile(new URL('../.env.production', import.meta.url));
const { DATABASE_URL, VITE_CLERK_PUBLISHABLE_KEY, DEMO_SECRET, DEMO_MODE, APP_ORIGIN } = process.env;

if (!DATABASE_URL) {
  console.warn('DATABASE_URL is not set. Bookings are kept in memory and reset when this function restarts.');
}

const db = await openDb({ url: DATABASE_URL, dataDir: 'memory://' });
await seed(db);

export default createApp({
  db,
  auth: createAuth({
    issuer: clerkIssuer(VITE_CLERK_PUBLISHABLE_KEY),
    demoSecret: DEMO_SECRET,
    demoEnabled: DEMO_MODE !== 'off',
    appOrigin: APP_ORIGIN,
  }),
});
