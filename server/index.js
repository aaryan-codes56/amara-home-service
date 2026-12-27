import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApp } from './app.js';
import { clerkIssuer, createAuth } from './auth.js';
import { openDb } from './db.js';
import { refreshSampleSchedules, seed } from './seed.js';

const {
  PORT = 5174,
  NODE_ENV = 'development',
  DATABASE_URL,
  DATA_DIR,
  VITE_CLERK_PUBLISHABLE_KEY,
  DEMO_SECRET,
  DEMO_MODE,
  APP_ORIGIN,
  REQUESTS_PER_MINUTE = 300,
} = process.env;

const isProduction = NODE_ENV === 'production';
const root = fileURLToPath(new URL('..', import.meta.url));
const issuer = clerkIssuer(VITE_CLERK_PUBLISHABLE_KEY);

if (isProduction && !DATABASE_URL) {
  console.warn('DATABASE_URL is not set, so data is kept in a local folder and may be lost on redeploy.');
}

// The ".nosync" ending stops iCloud from syncing live database files.
const db = await openDb({ url: DATABASE_URL, dataDir: DATA_DIR ?? `${root}.data.nosync` });
await seed(db);
setInterval(() => {
  refreshSampleSchedules(db).catch((err) => console.error('Could not refresh sample schedules:', err));
}, 6 * 60 * 60 * 1000).unref();

const app = createApp({
  db,
  auth: createAuth({ issuer, demoSecret: DEMO_SECRET, demoEnabled: DEMO_MODE !== 'off', appOrigin: APP_ORIGIN }),
  requestsPerMinute: Number(REQUESTS_PER_MINUTE),
  // Vite's dev server needs inline scripts, so the policy applies to the built app.
  csp: isProduction && contentPolicy(issuer),
});

let vite;
if (isProduction) {
  app.use(express.static(`${root}dist`, { index: false }));
  app.get('/{*path}', (_req, res) => res.sendFile(`${root}dist/index.html`));
} else {
  const { createServer } = await import('vite');
  vite = await createServer({ root, configLoader: 'native', server: { middlewareMode: true, hmr: { port: Number(PORT) + 20000 } }, appType: 'spa' });
  app.use(vite.middlewares);
}

const server = app.listen(PORT, (err) => {
  if (err) throw err;
  console.log(`Amara is running at http://localhost:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    server.close();
    server.closeAllConnections();
    await vite?.close();
    await db.close();
    process.exit(0);
  });
}

function contentPolicy(clerk) {
  const clerkHosts = clerk ? [clerk, 'https://*.clerk.accounts.dev', 'https://challenges.cloudflare.com'] : [];
  return {
    directives: {
      scriptSrc: ["'self'", ...clerkHosts],
      connectSrc: ["'self'", 'https://api.web3forms.com', 'https://clerk-telemetry.com', ...clerkHosts],
      imgSrc: ["'self'", 'data:', 'https://img.clerk.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      frameSrc: ["'self'", ...clerkHosts],
      workerSrc: ["'self'", 'blob:'],
      // Lets the production build be tried on http://localhost.
      upgradeInsecureRequests: null,
    },
  };
}
