import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth.js';
import { badRequest, conflict, notFound, parse } from '../errors.js';

export const QUICK_MESSAGES = {
  customer: ['Please call when you arrive.', 'There is parking outside the building.', 'Could you bring a ladder?'],
  provider: ['I will be there on time.', 'I am running about ten minutes late.', 'Please keep the area clear before I arrive.'],
};
export const QUICK_REPLIES = ['Thank you for the review.', 'Glad I could help. See you next time.', 'Thanks for the feedback. I will do better next time.'];
const messageBody = z.object({ text: z.string().trim().min(1, 'Write a message first.').max(500) });

/** A booking's own page, its messages, and the notifications built from the same events. */
export function messageRoutes({ db, auth }) {
  const router = Router();
  const signedIn = requireUser({ db, auth });

  const findForParticipant = async (id, user) => {
    const { rows } = /^\d{1,9}$/.test(id)
      ? await db.query(
          `SELECT b.id, b.status, b.starts_at AS "startsAt", b.ends_at AS "endsAt", b.price_inr AS price, b.notes,
                  b.created_at AS "createdAt", s.slug AS service, s.name AS "serviceName",
                  p.id AS "providerId", p.name AS "providerName",
                  split_part(coalesce(u.name, 'Customer'), ' ', 1) AS "customerName",
                  CASE WHEN b.customer_id = $2 THEN 'customer' ELSE 'provider' END AS role,
                  CASE WHEN b.customer_id = $2 OR b.status = 'accepted' THEN b.address END AS address,
                  CASE WHEN b.customer_id = $2 OR b.status = 'accepted' THEN b.phone END AS phone,
                  r.rating, r.comment, r.reply
           FROM bookings b JOIN services s ON s.slug = b.service_slug
           JOIN providers p ON p.id = b.provider_id JOIN users u ON u.id = b.customer_id
           LEFT JOIN reviews r ON r.booking_id = b.id
           WHERE b.id = $1 AND (b.customer_id = $2 OR p.user_id = $2)`,
          [id, user.id])
      : { rows: [] };
    if (!rows[0]) throw notFound('That booking does not exist.');
    return rows[0];
  };

  router.get('/bookings/:id', signedIn, async (req, res) => {
    const booking = await findForParticipant(req.params.id, req.user);
    const { rows: events } = await db.query(
      `SELECT id, actor, kind, body, created_at AS "createdAt" FROM booking_events
       WHERE booking_id = $1 ORDER BY created_at, id`,
      [booking.id],
    );
    res.json({
      ...booking,
      events,
      canMessage: ['pending', 'accepted', 'completed'].includes(booking.status),
      quickMessages: QUICK_MESSAGES[booking.role],
      canReply: booking.role === 'provider' && Boolean(booking.rating) && !booking.reply,
      quickReplies: QUICK_REPLIES,
    });
  });

  router.post('/bookings/:id/messages', signedIn, async (req, res) => {
    const { text } = parse(messageBody, req.body);
    const booking = await findForParticipant(req.params.id, req.user);
    // The demo is shared, so visitors can only send each other ready-made lines.
    if (req.user.is_demo && !QUICK_MESSAGES[booking.role].includes(text)) {
      throw badRequest('Demo accounts can send the ready-made messages only.');
    }
    const { rows } = await db.query(
      `INSERT INTO booking_events (booking_id, actor, kind, body)
       SELECT id, $2, 'message', $3 FROM bookings WHERE id = $1 AND status IN ('pending','accepted','completed')
       RETURNING id`,
      [booking.id, booking.role, text],
    );
    if (!rows[0]) throw conflict(`This booking was ${booking.status}, so messages are closed.`);
    res.status(201).json(rows[0]);
  });

  router.get('/notifications', signedIn, async (req, res) => {
    // What the other side did, on any booking this person is part of.
    const { rows } = await db.query(
      `SELECT e.id, e.kind, e.body, e.created_at AS "createdAt", e.created_at > me.notifications_seen_at AS unread,
              b.id AS "bookingId", s.name AS "serviceName", e.actor,
              CASE e.actor WHEN 'provider' THEN p.name
                   ELSE split_part(coalesce(c.name, 'Customer'), ' ', 1) END AS "from"
       FROM booking_events e
       JOIN bookings b ON b.id = e.booking_id JOIN services s ON s.slug = b.service_slug
       JOIN providers p ON p.id = b.provider_id JOIN users c ON c.id = b.customer_id
       JOIN users me ON me.id = $1
       WHERE (b.customer_id = $1 AND e.actor = 'provider') OR (p.user_id = $1 AND e.actor = 'customer')
       ORDER BY e.created_at DESC, e.id DESC LIMIT 20`,
      [req.user.id],
    );
    res.json({ unread: rows.filter((r) => r.unread).length, items: rows });
  });

  router.post('/notifications/seen', signedIn, async (req, res) => {
    await db.query('UPDATE users SET notifications_seen_at = now() WHERE id = $1', [req.user.id]);
    res.json({ unread: 0 });
  });

  return router;
}
