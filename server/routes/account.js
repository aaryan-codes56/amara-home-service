import { Router } from 'express';
import { z } from 'zod';
import { HttpError, notFound, parse } from '../errors.js';
import { requireUser } from '../auth.js';
import { ensureDemoData } from '../seed.js';

const demoBody = z.object({ role: z.enum(['customer', 'provider']) });
const nameBody = z.object({ name: z.string().trim().min(1).max(80) });

const toProfile = (user) => ({
  name: user.name, isDemo: user.is_demo, providerId: user.provider_id,
});

export function accountRoutes({ db, auth }) {
  const router = Router();
  const signedIn = requireUser({ db, auth });

  router.post('/demo', async (req, res) => {
    if (!auth.demoEnabled) throw notFound('Demo accounts are turned off.');
    const { role } = parse(demoBody, req.body);
    await ensureDemoData(db);
    res.json({ token: await auth.signDemo(role) });
  });

  router.get('/me', signedIn, (req, res) => res.json(toProfile(req.user)));

  router.patch('/me', signedIn, async (req, res) => {
    if (req.user.is_demo) throw new HttpError(403, 'Demo accounts cannot be renamed.');
    const { name } = parse(nameBody, req.body);
    await db.query('UPDATE users SET name = $1 WHERE id = $2', [name, req.user.id]);
    res.json(toProfile({ ...req.user, name }));
  });

  return router;
}
