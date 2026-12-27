import { Router } from 'express';
import { requireUser } from '../auth.js';
import { notFound } from '../errors.js';

export function favouriteRoutes({ db, auth }) {
  const router = Router();
  const signedIn = requireUser({ db, auth });

  router.get('/favourites', signedIn, async (req, res) => {
    const { rows } = await db.query(
      `SELECT p.id, p.name, p.city, p.area, st.rating, st.review_count AS "reviewCount",
              (SELECT array_agg(s.name ORDER BY s.name) FROM provider_services ps
               JOIN services s ON s.slug = ps.service_slug WHERE ps.provider_id = p.id) AS services
       FROM favourites f JOIN providers p ON p.id = f.provider_id
       JOIN provider_stats st ON st.provider_id = p.id
       WHERE f.user_id = $1 ORDER BY f.created_at DESC`,
      [req.user.id],
    );
    res.json(rows);
  });

  router.put('/favourites/:id', signedIn, async (req, res) => {
    const { rows } = /^\d{1,9}$/.test(req.params.id)
      ? await db.query(
          `WITH found AS (SELECT id FROM providers WHERE id = $2),
                saved AS (INSERT INTO favourites (user_id, provider_id) SELECT $1, id FROM found ON CONFLICT DO NOTHING)
           SELECT id FROM found`, [req.user.id, req.params.id])
      : { rows: [] };
    if (!rows[0]) throw notFound('That provider does not exist.');
    res.json({ saved: true });
  });

  router.delete('/favourites/:id', signedIn, async (req, res) => {
    if (/^\d{1,9}$/.test(req.params.id)) {
      await db.query('DELETE FROM favourites WHERE user_id = $1 AND provider_id = $2', [req.user.id, req.params.id]);
    }
    res.json({ saved: false });
  });

  return router;
}
