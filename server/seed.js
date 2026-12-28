import { AREAS, CATEGORIES, COMMENTS, CUSTOMER_NAMES, PROVIDER_NAMES, SERVICES, TEAMS } from './catalogue-data.js';
import { markDone } from './db.js';
import { QUICK_MESSAGES, QUICK_REPLIES } from './routes/messages.js';
import { MAX_DAYS_AHEAD, addDays, istDate, istInstant, isWorkingDay } from './schedule.js';

const SAMPLE_CONTACT = { address: 'Sample address', phone: '+91 90000 00000' };
const DEMO_PROVIDER = PROVIDER_NAMES[0];

const REQUESTED = { actor: 'customer', kind: 'requested' };
const ACCEPTED = [
  REQUESTED,
  { actor: 'provider', kind: 'accepted' },
  { actor: 'provider', kind: 'message', body: QUICK_MESSAGES.provider[0] },
  { actor: 'customer', kind: 'message', body: QUICK_MESSAGES.customer[0] },
];

/** Small seeded random generator, so every fresh database gets the same sample data. */
function createRandom(seed) {
  let state = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  return { next, int, pick: (list) => list[int(0, list.length - 1)] };
}

/** Adds bookings in one round trip. Any that would overlap an existing one are skipped. */
const insertBookings = (db, rows) =>
  db.query(
    `INSERT INTO bookings (customer_id, provider_id, service_slug, starts_at, ends_at, status, price_inr, address, phone, created_at)
     SELECT customer_id, provider_id, service_slug, starts_at,
            starts_at + make_interval(mins => duration_min), status, price_inr, $2, $3,
            least(now(), starts_at - interval '2 days')
     FROM jsonb_to_recordset($1::jsonb) AS x(
       customer_id int, provider_id int, service_slug text, starts_at timestamptz,
       duration_min int, status text, price_inr int)
     ON CONFLICT DO NOTHING RETURNING id, provider_id`,
    [JSON.stringify(rows), SAMPLE_CONTACT.address, SAMPLE_CONTACT.phone],
  );

/** Fills an empty database with the catalogue, sample providers and their reviews. */
export async function seed(db, now = new Date()) {
  await db.setUp(async (tx) => {
    const existing = await tx.query('SELECT 1 FROM categories LIMIT 1');
    if (existing.rows.length === 0) await seedCatalogue(tx, now);
    if (await markDone(tx, 'sample schedules', istDate(now))) await refreshSampleSchedules(tx, now);
  });
}

async function seedCatalogue(db, now) {
  const random = createRandom('amara');

  await db.query(
    `INSERT INTO categories (slug, name, sort)
     SELECT slug, name, sort FROM jsonb_to_recordset($1::jsonb) AS x(slug text, name text, sort int)`,
    [JSON.stringify(CATEGORIES.map(([slug, name], sort) => ({ slug, name, sort })))],
  );
  await db.query(
    `INSERT INTO services (slug, category_slug, name, description, duration_min)
     SELECT * FROM jsonb_to_recordset($1::jsonb)
       AS x(slug text, category_slug text, name text, description text, duration_min int)`,
    [JSON.stringify(SERVICES.map(([slug, category_slug, name, description, duration_min]) =>
      ({ slug, category_slug, name, description, duration_min })))],
  );

  const customers = await db.query(
    `INSERT INTO users (external_id, name)
     SELECT 'sample:' || n, name FROM unnest($1::text[]) WITH ORDINALITY AS x(name, n) RETURNING id`,
    [CUSTOMER_NAMES],
  );

  const providers = Object.keys(AREAS).flatMap((city, c) =>
    TEAMS.map(([categories, bio], t) => {
      const name = PROVIDER_NAMES[c * TEAMS.length + t];
      return {
        name, city, bio, categories,
        area: AREAS[city][t % AREAS[city].length],
        years: random.int(2, 18),
        work_start: random.pick([8, 9, 9, 10]),
        work_end: random.pick([18, 19, 20]),
        day_off: name === DEMO_PROVIDER ? null : random.pick([0, 1, 2, 3, null]),
      };
    }));
  const saved = await db.query(
    `INSERT INTO providers (name, city, area, bio, years, work_start, work_end, day_off, is_sample)
     SELECT name, city, area, bio, years, work_start, work_end, day_off, TRUE
     FROM jsonb_to_recordset($1::jsonb) AS x(name text, city text, area text, bio text, years int,
       work_start int, work_end int, day_off int) RETURNING id, name`,
    [JSON.stringify(providers)],
  );
  const idByName = new Map(saved.rows.map((r) => [r.name, r.id]));

  const prices = [];
  const history = [];
  for (const provider of providers) {
    const provider_id = idByName.get(provider.name);
    const offers = SERVICES.filter(([, category]) => provider.categories.includes(category))
      .map(([service_slug, , , , duration_min, typical]) => ({
        provider_id, service_slug, duration_min,
        price_inr: Math.max(99, Math.round((typical * (0.82 + random.next() * 0.4)) / 10) * 10 - 1),
      }));
    prices.push(...offers);
    const jobs = provider.name === DEMO_PROVIDER ? 34 : random.int(5, 14);
    for (let n = 0; n < jobs; n++) {
      const { duration_min, service_slug, price_inr } = random.pick(offers);
      history.push({
        provider_id, service_slug, duration_min, price_inr, status: 'completed',
        customer_id: random.pick(customers.rows).id,
        starts_at: istInstant(addDays(istDate(now), -random.int(4, provider.name === DEMO_PROVIDER ? 175 : 120)), random.int(10, 16) * 60),
      });
    }
  }
  await db.query(
    `INSERT INTO provider_services (provider_id, service_slug, price_inr)
     SELECT provider_id, service_slug, price_inr
     FROM jsonb_to_recordset($1::jsonb) AS x(provider_id int, service_slug text, price_inr int)`,
    [JSON.stringify(prices)],
  );

  const done = await insertBookings(db, history);
  const reviews = done.rows.filter(() => random.next() < 0.8).map(({ id }) => {
    const rating = random.pick([5, 5, 5, 5, 4, 4, 4, 3]);
    return { booking_id: id, rating, comment: random.pick(COMMENTS[rating]), reply: random.next() < 0.3 ? QUICK_REPLIES[rating > 3 ? 0 : 2] : null };
  });
  await db.query(
    `INSERT INTO reviews (booking_id, rating, comment, reply, created_at)
     SELECT x.booking_id, x.rating, x.comment, x.reply, b.ends_at + interval '3 hours'
     FROM jsonb_to_recordset($1::jsonb) AS x(booking_id int, rating int, comment text, reply text)
     JOIN bookings b ON b.id = x.booking_id`,
    [JSON.stringify(reviews)],
  );
}

/**
 * Keeps sample providers looking busy as real days pass: finishes their past
 * jobs and fills the days ahead. Running it again adds nothing new, because each
 * provider and date always produce the same jobs, and overlaps are skipped.
 */
export async function refreshSampleSchedules(db, now = new Date()) {
  await db.query(
    `UPDATE bookings b SET status = 'completed' FROM users u
     WHERE u.id = b.customer_id AND u.external_id LIKE 'sample:%' AND b.status = 'accepted' AND b.ends_at < $1`,
    [now],
  );
  const providers = await db.query('SELECT * FROM providers WHERE is_sample');
  const offers = await db.query(
    `SELECT ps.provider_id, ps.service_slug, ps.price_inr, s.duration_min
     FROM provider_services ps JOIN services s ON s.slug = ps.service_slug ORDER BY s.slug`,
  );
  const customers = await db.query("SELECT id FROM users WHERE external_id LIKE 'sample:%' ORDER BY id");
  const offersBy = Map.groupBy(offers.rows, (o) => o.provider_id);

  const rows = [];
  for (const provider of providers.rows) {
    for (let d = 0; d <= MAX_DAYS_AHEAD; d++) {
      const date = addDays(istDate(now), d);
      if (!isWorkingDay(provider, date)) continue;
      const random = createRandom(`${provider.name} ${date}`);
      let minute = provider.work_start * 60 + random.int(0, 5) * 30;
      while (random.next() < (provider.name === DEMO_PROVIDER ? 0.3 : 0.85)) {
        const { duration_min, service_slug, price_inr } = random.pick(offersBy.get(provider.id));
        if (minute + duration_min > provider.work_end * 60) break;
        const starts_at = istInstant(date, minute);
        if (starts_at > now) {
          rows.push({
            provider_id: provider.id, service_slug, duration_min, price_inr, starts_at,
            status: 'accepted', customer_id: random.pick(customers.rows).id,
          });
        }
        minute += duration_min + random.int(1, 4) * 30;
      }
    }
  }
  await insertBookings(db, rows);
}

/**
 * Sets up the shared demo accounts, and tops them up so each visitor finds
 * something to do: a request to accept, a job to complete and a job to review.
 */
export async function ensureDemoData(db, now = new Date()) {
  const { rows: users } = await db.query(
    `INSERT INTO users (external_id, name, is_demo)
     VALUES ('demo:customer', 'Demo customer', TRUE), ('demo:provider', $1, TRUE)
     ON CONFLICT (external_id) DO UPDATE SET is_demo = TRUE RETURNING id, external_id`,
    [DEMO_PROVIDER],
  );
  const customer_id = users.find((u) => u.external_id === 'demo:customer').id;
  const { rows: [provider] } = await db.query(
    `UPDATE providers SET user_id = $1, work_start = 9, work_end = 18, day_off = NULL, time_off = '{}'
     WHERE name = $2 AND is_sample RETURNING id`,
    [users.find((u) => u.external_id === 'demo:provider').id, DEMO_PROVIDER],
  );
  // Undo whatever the last visitor did to the services and prices.
  const standard = SERVICES.filter(([, category]) => TEAMS[0][0].includes(category)).map(([slug, , , , , price]) => ({ slug, price }));
  await db.query(
    `WITH standard AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS x(slug text, price int)),
          removed AS (DELETE FROM provider_services WHERE provider_id = $1 AND service_slug NOT IN (SELECT slug FROM standard))
     INSERT INTO provider_services (provider_id, service_slug, price_inr) SELECT $1::int, slug, price FROM standard
     ON CONFLICT (provider_id, service_slug) DO UPDATE SET price_inr = excluded.price_inr`,
    [provider.id, JSON.stringify(standard)],
  );
  const { rows: offers } = await db.query(
    `SELECT ps.service_slug, ps.price_inr, s.duration_min FROM provider_services ps
     JOIN services s ON s.slug = ps.service_slug WHERE ps.provider_id = $1 ORDER BY s.slug`,
    [provider.id],
  );

  const { rows: [have] } = await db.query(
    `SELECT (count(*) FILTER (WHERE b.status = 'pending' AND b.starts_at > $3))::int AS pending,
            (count(*) FILTER (WHERE b.status = 'accepted' AND b.starts_at < $3))::int AS to_complete,
            (count(*) FILTER (WHERE b.status = 'completed' AND r.booking_id IS NULL))::int AS to_review
     FROM bookings b LEFT JOIN reviews r ON r.booking_id = b.id
     WHERE b.customer_id = $1 AND b.provider_id = $2`,
    [customer_id, provider.id, now],
  );

  const today = istDate(now);
  const tryTimes = async (days, status, offer, story) => {
    for (const day of days) {
      for (const hour of [11, 15, 9, 13, 17]) {
        const { rows } = await insertBookings(db, [{
          ...offer, customer_id, provider_id: provider.id, status, starts_at: istInstant(addDays(today, day), hour * 60),
        }]);
        if (rows.length) {
          await db.query(
            `INSERT INTO booking_events (booking_id, actor, kind, body, created_at)
             SELECT b.id, x.actor, x.kind, x.body, b.created_at + make_interval(mins => (x.n * 7)::int)
             FROM bookings b, jsonb_to_recordset($2::jsonb) AS x(actor text, kind text, body text, n int) WHERE b.id = $1`,
            [rows[0].id, JSON.stringify(story.map((step, n) => ({ ...step, n })))],
          );
          return;
        }
      }
    }
  };
  if (!have.to_review) await tryTimes([-3], 'completed', offers[0], [...ACCEPTED, { actor: 'provider', kind: 'completed' }]);
  if (!have.to_complete) await tryTimes([-1, -2], 'accepted', offers[2], ACCEPTED);
  if (!have.pending) await tryTimes([2, 3, 4], 'pending', offers[4], [REQUESTED]);
}
