import { Router } from 'express';
import { z } from 'zod';
import { requireProvider, requireUser } from '../auth.js';
import { PG_UNIQUE_VIOLATION } from '../db.js';
import { HttpError, badRequest, conflict, parse } from '../errors.js';

const profileFields = {
  name: z.string().trim().min(2, 'Enter the name customers will see.').max(80),
  area: z.string().trim().min(2, 'Enter the area you work in.').max(80),
  bio: z.string().trim().min(20, 'Write at least 20 characters about your work.').max(400),
  years: z.number().int().min(0).max(60),
};
const services = z.array(z.object({
  slug: z.string().max(80),
  price: z.number().int('Use whole rupees.').min(1, 'Enter a price.').max(100000),
})).min(1, 'Pick at least one service.').max(40)
  .refine((list) => new Set(list.map((s) => s.slug)).size === list.length, 'Each service can be listed once.');

const joinBody = z.object({ ...profileFields, city: z.string().trim().min(2).max(60), services });

const scheduleFields = {
  workStart: z.number().int().min(8, 'Hours can start from 8 am.').max(19),
  workEnd: z.number().int().min(9).max(20, 'Hours can end by 8 pm.'),
  dayOff: z.number().int().min(0).max(6).nullable(),
  timeOff: z.array(z.iso.date()).max(60).transform((days) => [...new Set(days)].toSorted()),
  services,
};
const hoursInOrder = [(b) => b.workStart < b.workEnd, 'Closing time must be after opening time.'];
const settingsBody = z.object({ ...profileFields, ...scheduleFields }).refine(...hoursInOrder);
const demoSettingsBody = z.object(scheduleFields).refine(...hoursInOrder);

export function providerRoutes({ db, auth }) {
  const router = Router();
  const signedIn = requireUser({ db, auth });

  const checkServices = async (list) => {
    const { rows } = await db.query('SELECT slug FROM services WHERE slug = ANY($1::text[])', [list.map((s) => s.slug)]);
    if (rows.length !== list.length) throw badRequest('One of those services does not exist.');
  };

  router.post('/providers', signedIn, async (req, res) => {
    if (req.user.is_demo) throw new HttpError(403, 'Create your own account to offer services.');
    if (req.user.provider_id) throw conflict('You already have a provider profile.');
    const body = parse(joinBody, req.body);
    await checkServices(body.services);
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

  router.get('/provider/profile', signedIn, requireProvider, async (req, res) => {
    const [profile, offers] = await Promise.all([
      db.query(
        `SELECT id, name, city, area, bio, years, work_start AS "workStart", work_end AS "workEnd",
                day_off AS "dayOff", time_off AS "timeOff" FROM providers WHERE id = $1`, [req.user.provider_id]),
      db.query('SELECT service_slug AS slug, price_inr AS price FROM provider_services WHERE provider_id = $1', [req.user.provider_id]),
    ]);
    res.json({ ...profile.rows[0], services: offers.rows });
  });

  // Existing bookings keep their time and price. New settings apply to new bookings.
  router.put('/provider/profile', signedIn, requireProvider, async (req, res) => {
    // The demo is shared, so its public name and text cannot be edited.
    const body = parse(req.user.is_demo ? demoSettingsBody : settingsBody, req.body);
    await checkServices(body.services);
    await db.query(
      `WITH saved AS (
         UPDATE providers SET name = coalesce($2, name), area = coalesce($3, area), bio = coalesce($4, bio),
           years = coalesce($5, years), work_start = $6, work_end = $7, day_off = $8, time_off = $9::text[]
         WHERE id = $1 RETURNING id
       ), offers AS (
         SELECT saved.id, x.slug, x.price FROM saved, jsonb_to_recordset($10::jsonb) AS x(slug text, price int)
       ), removed AS (
         DELETE FROM provider_services WHERE provider_id = $1 AND service_slug NOT IN (SELECT slug FROM offers)
       )
       INSERT INTO provider_services (provider_id, service_slug, price_inr) SELECT id, slug, price FROM offers
       ON CONFLICT (provider_id, service_slug) DO UPDATE SET price_inr = excluded.price_inr`,
      [req.user.provider_id, body.name ?? null, body.area ?? null, body.bio ?? null, body.years ?? null,
        body.workStart, body.workEnd, body.dayOff, body.timeOff, JSON.stringify(body.services)],
    );
    res.json({ saved: true });
  });

  router.get('/provider/insights', signedIn, requireProvider, async (req, res) => {
    const id = [req.user.provider_id];
    const [months, services, totals] = await Promise.all([
      db.query(
        `WITH span AS (SELECT date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AS this_month)
         SELECT to_char(m, 'YYYY-MM') AS month, coalesce(sum(b.price_inr), 0)::int AS earned, count(b.id)::int AS jobs
         FROM span, generate_series(this_month - interval '5 months', this_month, interval '1 month') AS m
         LEFT JOIN bookings b ON b.provider_id = $1 AND b.status = 'completed'
           AND date_trunc('month', b.starts_at AT TIME ZONE 'Asia/Kolkata') = m
         GROUP BY m ORDER BY m`, id),
      db.query(
        `SELECT s.name, sum(b.price_inr)::int AS earned, count(*)::int AS jobs
         FROM bookings b JOIN services s ON s.slug = b.service_slug
         WHERE b.provider_id = $1 AND b.status = 'completed'
         GROUP BY s.slug ORDER BY earned DESC, s.name LIMIT 5`, id),
      db.query(
        `SELECT coalesce(sum(price_inr) FILTER (WHERE status = 'completed'), 0)::int AS earned,
                (count(*) FILTER (WHERE status = 'completed'))::int AS completed,
                coalesce(sum(price_inr) FILTER (WHERE status = 'accepted' AND starts_at > now()), 0)::int AS "bookedAhead",
                (count(*) FILTER (WHERE status = 'accepted' AND starts_at > now()))::int AS upcoming,
                (SELECT count(*)::int FROM (
                   SELECT customer_id FROM bookings WHERE provider_id = $1 AND status = 'completed'
                   GROUP BY customer_id HAVING count(*) > 1) AS r) AS "repeatCustomers"
         FROM bookings WHERE provider_id = $1`, id),
    ]);
    res.json({ months: months.rows, services: services.rows, ...totals.rows[0] });
  });

  return router;
}
