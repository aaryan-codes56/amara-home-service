import { Router } from 'express';
import { z } from 'zod';
import { PG_UNIQUE_VIOLATION } from '../db.js';
import { HttpError, badRequest, conflict, notFound, parse } from '../errors.js';
import { requireUser } from '../auth.js';
import { ensureDemoData } from '../seed.js';

const demoBody = z.object({ role: z.enum(['customer', 'provider']) });
const nameBody = z.object({ name: z.string().trim().min(1).max(80) });
const joinBody = z.object({
  name: z.string().trim().min(2, 'Enter the name customers will see.').max(80),
  city: z.string().trim().min(2).max(60),
  area: z.string().trim().min(2, 'Enter the area you work in.').max(80),
  bio: z.string().trim().min(20, 'Write at least 20 characters about your work.').max(400),
  years: z.number().int().min(0).max(60),
  services: z.array(z.object({
    slug: z.string().max(80),
    price: z.number().int('Use whole rupees.').min(1, 'Enter a price.').max(100000),
  })).min(1, 'Pick at least one service.').max(40),
});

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

  router.post('/providers', signedIn, async (req, res) => {
    if (req.user.is_demo) throw new HttpError(403, 'Create your own account to offer services.');
    if (req.user.provider_id) throw conflict('You already have a provider profile.');
    const body = parse(joinBody, req.body);
    const slugs = body.services.map((s) => s.slug);
    const known = await db.query('SELECT slug FROM services WHERE slug = ANY($1::text[])', [slugs]);
    if (known.rows.length !== slugs.length) throw badRequest('One of those services does not exist.');
    try {
      // One statement, so a profile can never be saved without its prices.
      const { rows } = await db.query(
        `WITH created AS (
           INSERT INTO providers (user_id, name, city, area, bio, years)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
         ), priced AS (
           INSERT INTO provider_services (provider_id, service_slug, price_inr)
           SELECT created.id, x.slug, x.price
           FROM created, jsonb_to_recordset($7::jsonb) AS x(slug text, price int)
         )
         SELECT id FROM created`,
        [req.user.id, body.name, body.city, body.area, body.bio, body.years, JSON.stringify(body.services)],
      );
      res.status(201).json({ id: rows[0].id });
    } catch (err) {
      if (err.code === PG_UNIQUE_VIOLATION) throw conflict('You already have a provider profile.');
      throw err;
    }
  });

  return router;
}
