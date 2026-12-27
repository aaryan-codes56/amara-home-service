import { Router } from 'express';
import { z } from 'zod';
import { PG_EXCLUSION_VIOLATION, PG_UNIQUE_VIOLATION } from '../db.js';
import { badRequest, conflict, notFound, parse } from '../errors.js';
import { requireProvider, requireUser } from '../auth.js';
import { isBookable } from '../schedule.js';
import { QUICK_REPLIES } from './messages.js';

const startsAt = z.iso.datetime().transform((v) => new Date(v));
const createBody = z.object({
  providerId: z.number().int().positive(),
  service: z.string().max(80),
  startsAt,
  address: z.string().trim().min(8, 'Enter the full address.').max(200),
  phone: z.string().trim().regex(/^(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/, 'Enter a 10-digit Indian mobile number.'),
  notes: z.string().trim().max(300).optional(),
});
const rescheduleBody = z.object({ startsAt });
const reviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

const replyBody = z.object({ text: z.string().trim().min(1, 'Write a reply first.').max(500) });

// Anyone can use the shared demo accounts, so nothing typed there is stored.
export const DEMO_CONTACT = { address: '14 Sample Street, Indiranagar, Bengaluru', phone: '+91 90000 00000', notes: null };

// What a provider may do, which states it can be done from, and where it leads.
const PROVIDER_ACTIONS = {
  accept: { from: ['pending'], to: 'accepted' },
  decline: { from: ['pending'], to: 'declined' },
  cancel: { from: ['accepted'], to: 'cancelled' },
  complete: { from: ['accepted'], to: 'completed', onlyAfterStart: true },
};

/**
 * Finishes a "WITH changed AS (UPDATE … RETURNING id, status)" query by recording what
 * happened. Being one statement, the change and its record are saved together or not at all.
 */
const andRecord = (actor, kind) => `, logged AS (
    INSERT INTO booking_events (booking_id, actor, kind) SELECT id, '${actor}', '${kind}' FROM changed
  ) SELECT id, status FROM changed`;

/**
 * Starts a query that puts time on a provider's calendar, by waiting for its turn on that
 * calendar. The table's constraint already rules out double bookings, but without a queue two
 * overlapping changes can each wait for the other, until Postgres gives up on one a second later.
 */
const inTurn = (providerParam) =>
  `WITH turn AS (SELECT id AS provider FROM providers WHERE id = ${providerParam} FOR NO KEY UPDATE), changed AS (`;

const slotTaken = (err) => {
  if (err.code === PG_EXCLUSION_VIOLATION) throw conflict('That time was just taken. Pick another one.');
  throw err;
};

export function bookingRoutes({ db, auth }) {
  const router = Router();
  router.param('id', (_req, _res, next, id) => {
    if (!/^\d{1,9}$/.test(id)) throw notFound('That booking does not exist.');
    next();
  });
  const signedIn = requireUser({ db, auth });

  const checkBookable = ({ provider, startsAt, durationMin }) => {
    if (!isBookable({ provider, startsAt, durationMin })) {
      throw badRequest('The provider is not available at that time.');
    }
    return new Date(startsAt.getTime() + durationMin * 60_000);
  };

  /** Explains why an update matched nothing, without revealing other people's bookings. */
  const explainMiss = async (column, ownerId, id, message) => {
    const { rows } = await db.query(`SELECT status FROM bookings WHERE id = $1 AND ${column} = $2`, [id, ownerId]);
    throw rows[0] ? conflict(message(rows[0].status)) : notFound('That booking does not exist.');
  };

  // ---- Customer ----

  router.get('/bookings', signedIn, async (req, res) => {
    const { rows } = await db.query(
      `SELECT b.id, b.status, b.starts_at AS "startsAt", b.ends_at AS "endsAt", b.price_inr AS price,
              b.address, b.notes, s.slug AS service, s.name AS "serviceName",
              p.id AS "providerId", p.name AS "providerName", r.rating, r.comment
       FROM bookings b JOIN services s ON s.slug = b.service_slug
       JOIN providers p ON p.id = b.provider_id LEFT JOIN reviews r ON r.booking_id = b.id
       WHERE b.customer_id = $1 ORDER BY b.starts_at DESC LIMIT 200`,
      [req.user.id],
    );
    res.json(rows);
  });

  router.post('/bookings', signedIn, async (req, res) => {
    const input = req.user.is_demo ? { ...req.body, ...DEMO_CONTACT, notes: undefined } : req.body;
    const body = parse(createBody, input);
    const { rows: [offer] } = await db.query(
      `SELECT p.*, ps.price_inr, s.duration_min
       FROM provider_services ps JOIN providers p ON p.id = ps.provider_id
       JOIN services s ON s.slug = ps.service_slug
       WHERE ps.provider_id = $1 AND ps.service_slug = $2`,
      [body.providerId, body.service],
    );
    if (!offer) throw notFound('This provider does not offer that service.');
    if (offer.id === req.user.provider_id) throw badRequest('You cannot book yourself.');
    const endsAt = checkBookable({ provider: offer, startsAt: body.startsAt, durationMin: offer.duration_min });

    const { rows } = await db.query(
      `${inTurn('$2')}
       INSERT INTO bookings (customer_id, provider_id, service_slug, starts_at, ends_at, price_inr, address, phone, notes)
       SELECT $1::int, provider, $3, $4::timestamptz, $5::timestamptz, $6::int, $7, $8, $9 FROM turn
       RETURNING id, status)${andRecord('customer', 'requested')}`,
      [req.user.id, offer.id, body.service, body.startsAt, endsAt, offer.price_inr, body.address, body.phone, body.notes || null],
    ).catch(slotTaken);
    res.status(201).json({ id: rows[0].id, status: 'pending' });
  });

  router.post('/bookings/:id/cancel', signedIn, async (req, res) => {
    const { rows } = await db.query(
      `WITH changed AS (
       UPDATE bookings SET status = 'cancelled'
       WHERE id = $1 AND customer_id = $2 AND status IN ('pending','accepted') AND starts_at > now()
       RETURNING id, status)${andRecord('customer', 'cancelled')}`,
      [req.params.id, req.user.id],
    );
    if (!rows[0]) await explainMiss('customer_id', req.user.id, req.params.id, () => 'This booking can no longer be cancelled.');
    res.json(rows[0]);
  });

  router.post('/bookings/:id/reschedule', signedIn, async (req, res) => {
    const body = parse(rescheduleBody, req.body);
    const { rows: [booking] } = await db.query(
      `SELECT p.*, (extract(epoch FROM b.ends_at - b.starts_at) / 60)::int AS duration_min
       FROM bookings b JOIN providers p ON p.id = b.provider_id
       WHERE b.id = $1 AND b.customer_id = $2`,
      [req.params.id, req.user.id],
    );
    if (!booking) throw notFound('That booking does not exist.');
    const endsAt = checkBookable({ provider: booking, startsAt: body.startsAt, durationMin: booking.duration_min });

    // Back to pending: the provider agreed to the old time, not this one.
    const { rows } = await db.query(
      `${inTurn('$5')}
       UPDATE bookings SET starts_at = $3, ends_at = $4, status = 'pending' FROM turn
       WHERE provider_id = provider AND id = $1 AND customer_id = $2 AND status IN ('pending','accepted') AND starts_at > now()
       RETURNING id, status)${andRecord('customer', 'rescheduled')}`,
      [req.params.id, req.user.id, body.startsAt, endsAt, booking.id],
    ).catch(slotTaken);
    if (!rows[0]) throw conflict('This booking can no longer be moved.');
    res.json(rows[0]);
  });

  router.post('/bookings/:id/review', signedIn, async (req, res) => {
    const { rating, comment } = parse(reviewBody, req.body);
    try {
      const { rows } = await db.query(
        `WITH changed AS (
         INSERT INTO reviews (booking_id, rating, comment)
         SELECT id, $3, $4 FROM bookings WHERE id = $1 AND customer_id = $2 AND status = 'completed'
         RETURNING booking_id AS id, 'completed' AS status)${andRecord('customer', 'reviewed')}`,
        [req.params.id, req.user.id, rating, req.user.is_demo ? null : comment || null],
      );
      if (!rows[0]) await explainMiss('customer_id', req.user.id, req.params.id, () => 'You can review a job once it is completed.');
      res.status(201).json({ rating });
    } catch (err) {
      if (err.code === PG_UNIQUE_VIOLATION) throw conflict('You have already reviewed this job.');
      throw err;
    }
  });

  // ---- Provider ----

  router.get('/provider/bookings', signedIn, requireProvider, async (req, res) => {
    const { rows } = await db.query(
      `SELECT b.id, b.status, b.starts_at AS "startsAt", b.ends_at AS "endsAt", b.price_inr AS price, b.notes,
              s.name AS "serviceName", split_part(coalesce(u.name, 'Customer'), ' ', 1) AS customer, r.rating,
              -- Contact details are shared only while there is a job to do.
              CASE WHEN b.status = 'accepted' THEN b.address END AS address,
              CASE WHEN b.status = 'accepted' THEN b.phone END AS phone
       FROM bookings b JOIN services s ON s.slug = b.service_slug
       JOIN users u ON u.id = b.customer_id LEFT JOIN reviews r ON r.booking_id = b.id
       WHERE b.provider_id = $1 ORDER BY b.starts_at DESC LIMIT 300`,
      [req.user.provider_id],
    );
    res.json(rows);
  });

  router.post('/provider/bookings/:id/reply', signedIn, requireProvider, async (req, res) => {
    const { text } = parse(replyBody, req.body);
    if (req.user.is_demo && !QUICK_REPLIES.includes(text)) throw badRequest('Demo accounts can post the ready-made replies only.');
    const { rows } = await db.query(
      `WITH changed AS (
       UPDATE reviews r SET reply = $3 FROM bookings b
       WHERE b.id = r.booking_id AND b.id = $1 AND b.provider_id = $2 AND r.reply IS NULL
       RETURNING b.id, b.status)${andRecord('provider', 'replied')}`,
      [req.params.id, req.user.provider_id, text],
    );
    if (!rows[0]) await explainMiss('provider_id', req.user.provider_id, req.params.id, () => 'There is no review waiting for a reply.');
    res.status(201).json({ reply: text });
  });

  router.post('/provider/bookings/:id/:action', signedIn, requireProvider, async (req, res) => {
    const action = Object.hasOwn(PROVIDER_ACTIONS, req.params.action) && PROVIDER_ACTIONS[req.params.action];
    if (!action) throw notFound('Unknown action.');
    // The allowed states are part of the UPDATE, so two clicks at once cannot both win.
    const { rows } = await db.query(
      `${inTurn('$2')}
       UPDATE bookings SET status = $3 FROM turn
       WHERE id = $1 AND provider_id = provider AND status = ANY($4::text[]) AND ($5::boolean IS FALSE OR starts_at <= now())
       RETURNING id, status)${andRecord('provider', action.to)}`,
      [req.params.id, req.user.provider_id, action.to, action.from, Boolean(action.onlyAfterStart)],
    );
    if (!rows[0]) {
      await explainMiss('provider_id', req.user.provider_id, req.params.id, (status) =>
        action.onlyAfterStart && action.from.includes(status)
          ? 'You can complete this job once it has started.'
          : `This booking is already ${status}.`);
    }
    res.json(rows[0]);
  });

  return router;
}
