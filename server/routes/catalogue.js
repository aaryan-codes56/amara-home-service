import { Router } from 'express';
import { z } from 'zod';
import { notFound, parse } from '../errors.js';
import { addDays, istDate, istInstant, isWorkingDay, openSlots } from '../schedule.js';

const date = z.iso.date();
const text = z.string().trim().max(80).optional().transform((v) => v || null);

const serviceQuery = z.object({ q: text, category: text, city: text });
const providerQuery = z.object({
  city: text,
  date: date.optional(),
  sort: z.enum(['rating', 'price', 'soonest']).default('rating'),
});
const searchQuery = z.object({ q: z.string().trim().min(1).max(60) });
const availabilityQuery = z.object({ service: z.string().max(80), date });

const SORTS = {
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviewCount - a.reviewCount,
  price: (a, b) => a.price - b.price,
  soonest: (a, b) => (a.slots[0] ?? '~').localeCompare(b.slots[0] ?? '~') || a.price - b.price,
};

const dayOf = ({ provider, date, durationMin, busy }) => ({
  date,
  workStart: provider.work_start,
  workEnd: provider.work_end,
  closed: !isWorkingDay(provider, date),
  // Times only. Nothing about who booked them.
  busy: busy.map((b) => ({ start: b.starts_at, end: b.ends_at })),
  slots: openSlots({ provider, date, durationMin, busy }).map((s) => s.toISOString()),
});

export function catalogueRoutes({ db }) {
  const router = Router();

  const findService = async (slug) => {
    const { rows } = await db.query(
      `SELECT s.slug, s.name, s.description, s.duration_min AS "durationMin",
              c.slug AS category, c.name AS "categoryName"
       FROM services s JOIN categories c ON c.slug = s.category_slug WHERE s.slug = $1`,
      [slug],
    );
    if (!rows[0]) throw notFound('That service does not exist.');
    return rows[0];
  };

  const busyOn = async (providerIds, day) => {
    const { rows } = await db.query(
      `SELECT provider_id, starts_at, ends_at FROM bookings
       WHERE provider_id = ANY($1::int[]) AND status IN ('pending','accepted')
         AND starts_at < $3 AND ends_at > $2
       ORDER BY starts_at`,
      [providerIds, istInstant(day), istInstant(addDays(day, 1))],
    );
    return Map.groupBy(rows, (row) => row.provider_id);
  };

  router.get('/meta', async (_req, res) => {
    const [categories, cities, stats] = await Promise.all([
      db.query('SELECT slug, name FROM categories ORDER BY sort'),
      db.query('SELECT DISTINCT city FROM providers ORDER BY city'),
      db.query(
        `SELECT (SELECT count(*) FROM providers)::int AS providers, (SELECT count(*) FROM services)::int AS services,
                count(*)::int AS reviews, round(avg(rating), 1)::float AS rating FROM reviews`),
    ]);
    res.json({ categories: categories.rows, cities: cities.rows.map((r) => r.city), stats: stats.rows[0] });
  });

  router.get('/services', async (req, res) => {
    const { q, category, city } = parse(serviceQuery, req.query);
    const { rows } = await db.query(
      `SELECT s.slug, s.name, s.description, s.duration_min AS "durationMin", s.category_slug AS category,
              min(ps.price_inr) AS "fromPrice", count(p.id)::int AS "providerCount"
       FROM services s
       JOIN categories c ON c.slug = s.category_slug
       LEFT JOIN provider_services ps ON ps.service_slug = s.slug
         AND ($3::text IS NULL OR ps.provider_id IN (SELECT id FROM providers WHERE city = $3))
       LEFT JOIN providers p ON p.id = ps.provider_id
       WHERE ($1::text IS NULL OR strpos(lower(s.name || ' ' || s.description || ' ' || c.name), lower($1)) > 0)
         AND ($2::text IS NULL OR s.category_slug = $2)
       GROUP BY s.slug, c.sort
       ORDER BY c.sort, s.name`,
      [q, category, city],
    );
    res.json(rows);
  });

  // strpos, not LIKE, so that % and _ in a search are ordinary characters.
  router.get('/search', async (req, res) => {
    const { q } = parse(searchQuery, req.query);
    const [services, providers] = await Promise.all([
      db.query(
        `SELECT s.slug, s.name, c.name AS category
         FROM services s JOIN categories c ON c.slug = s.category_slug
         WHERE strpos(lower(s.name || ' ' || s.description || ' ' || c.name), lower($1)) > 0
         ORDER BY strpos(lower(s.name), lower($1)) = 0, s.name LIMIT 6`, [q]),
      db.query(
        `SELECT p.id, p.name, p.area, p.city FROM providers p JOIN provider_stats st ON st.provider_id = p.id
         WHERE strpos(lower(p.name || ' ' || p.area || ' ' || p.city), lower($1)) > 0
         ORDER BY strpos(lower(p.name), lower($1)) = 0, st.rating DESC NULLS LAST, p.name LIMIT 5`, [q]),
    ]);
    res.json({ services: services.rows, providers: providers.rows });
  });

  router.get('/services/:slug', async (req, res) => {
    res.json(await findService(req.params.slug));
  });

  router.get('/services/:slug/providers', async (req, res) => {
    const service = await findService(req.params.slug);
    const { city, sort, date: day = istDate(new Date()) } = parse(providerQuery, req.query);
    const { rows } = await db.query(
      `SELECT p.*, ps.price_inr, st.rating, st.review_count, st.jobs_done
       FROM provider_services ps
       JOIN providers p ON p.id = ps.provider_id
       JOIN provider_stats st ON st.provider_id = p.id
       WHERE ps.service_slug = $1 AND ($2::text IS NULL OR p.city = $2)`,
      [service.slug, city],
    );
    const busy = await busyOn(rows.map((r) => r.id), day);
    const providers = rows.map((p) => ({
      id: p.id, name: p.name, city: p.city, area: p.area, years: p.years,
      price: p.price_inr, rating: p.rating, reviewCount: p.review_count, jobsDone: p.jobs_done,
      ...dayOf({ provider: p, date: day, durationMin: service.durationMin, busy: busy.get(p.id) ?? [] }),
    }));
    res.json(providers.sort(SORTS[sort]));
  });

  const findProvider = async (id) => {
    const { rows } = /^\d{1,9}$/.test(id)
      ? await db.query(
          `SELECT p.*, st.rating, st.review_count, st.jobs_done
           FROM providers p JOIN provider_stats st ON st.provider_id = p.id WHERE p.id = $1`, [id])
      : { rows: [] };
    if (!rows[0]) throw notFound('That provider does not exist.');
    return rows[0];
  };

  router.get('/providers/:id', async (req, res) => {
    const p = await findProvider(req.params.id);
    const [services, reviews] = await Promise.all([
      db.query(
        `SELECT s.slug, s.name, s.duration_min AS "durationMin", ps.price_inr AS price
         FROM provider_services ps JOIN services s ON s.slug = ps.service_slug
         WHERE ps.provider_id = $1 ORDER BY s.name`, [p.id]),
      db.query(
        `SELECT r.rating, r.comment, r.reply, r.created_at AS "createdAt", s.name AS service,
                split_part(coalesce(u.name, 'Customer'), ' ', 1) AS author
         FROM reviews r JOIN bookings b ON b.id = r.booking_id
         JOIN services s ON s.slug = b.service_slug JOIN users u ON u.id = b.customer_id
         WHERE b.provider_id = $1 ORDER BY r.created_at DESC LIMIT 20`, [p.id]),
    ]);
    res.json({
      id: p.id, name: p.name, city: p.city, area: p.area, bio: p.bio, years: p.years,
      workStart: p.work_start, workEnd: p.work_end, dayOff: p.day_off, isSample: p.is_sample,
      rating: p.rating, reviewCount: p.review_count, jobsDone: p.jobs_done,
      services: services.rows, reviews: reviews.rows,
    });
  });

  router.get('/providers/:id/availability', async (req, res) => {
    const query = parse(availabilityQuery, req.query);
    const [provider, service] = await Promise.all([findProvider(req.params.id), findService(query.service)]);
    const busy = await busyOn([provider.id], query.date);
    res.json(dayOf({
      provider, date: query.date, durationMin: service.durationMin, busy: busy.get(provider.id) ?? [],
    }));
  });

  return router;
}
