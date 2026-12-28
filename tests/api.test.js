import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { clerkIssuer, createAuth } from '../server/auth.js';
import { openDb } from '../server/db.js';
import { DEMO_CONTACT } from '../server/routes/bookings.js';
import { addDays, istDate, istInstant } from '../server/schedule.js';
import { refreshSampleSchedules, seed } from '../server/seed.js';

const ISSUER = 'https://clerk.test';
const CONTACT = { address: '22 Test Road, Bengaluru', phone: '9876543210' };
const day = addDays(istDate(new Date()), 5);
const at = (hour, date = day) => istInstant(date, hour * 60).toISOString();

let db, app, keys, provider, other;

const tokenFor = (sub, { key = keys.privateKey, issuer = ISSUER, expires = '5m' } = {}) =>
  new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject(sub).setIssuer(issuer).setIssuedAt().setExpirationTime(expires).sign(key);

const as = async (who, method, path, body) =>
  request(app)[method](`/api${path}`).set('Authorization', `Bearer ${await tokenFor(who)}`).send(body);

const book = (who, overrides = {}) =>
  as(who, 'post', '/bookings', { providerId: provider, service: 'tap-repair', startsAt: at(10), ...CONTACT, ...overrides });

const join = async (who, name) => {
  const res = await as(who, 'post', '/providers', {
    name, city: 'Bengaluru', area: 'Indiranagar', years: 3, bio: 'Fixes taps carefully and on time.',
    services: [{ slug: 'tap-repair', price: 150 }, { slug: 'fan-repair', price: 250 }],
  });
  expect(res.status).toBe(201);
  return res.body.id;
};

const moveToPast = (id) =>
  db.query("UPDATE bookings SET starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' WHERE id = $1", [id]);

beforeAll(async () => {
  keys = await generateKeyPair('RS256');
  const jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'k1', alg: 'RS256' }] });
  db = await openDb({ url: process.env.TEST_DATABASE_URL });
  await seed(db);
  app = createApp({ db, auth: createAuth({ issuer: ISSUER, jwks, demoSecret: 'test' }), requestsPerMinute: 100_000 });
  provider = await join('pro', 'Test Provider');
  other = await join('other-pro', 'Other Provider');
}, 60_000);

afterAll(() => db.close());
beforeEach(async () => {
  const ours = 'SELECT id FROM bookings WHERE provider_id = ANY($1::int[])';
  await db.query(`DELETE FROM reviews WHERE booking_id IN (${ours})`, [[provider, other]]);
  await db.query('DELETE FROM bookings WHERE provider_id = ANY($1::int[])', [[provider, other]]);
});

describe('signing in', () => {
  it('rejects missing, forged, expired and foreign tokens', async () => {
    const { privateKey: wrongKey } = await generateKeyPair('RS256');
    const bad = [
      undefined, 'nonsense',
      await tokenFor('ana', { key: wrongKey }),
      await tokenFor('ana', { expires: '-1m' }),
      await tokenFor('ana', { issuer: 'https://evil.test' }),
    ];
    for (const token of bad) {
      const res = await request(app).get('/api/bookings').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });
  it('does not let a Clerk-style token claim to be a demo session', async () => {
    const res = await request(app).get('/api/me')
      .set('Authorization', `Bearer ${await tokenFor('demo:provider', { issuer: 'amara-demo' })}`);
    expect(res.status).toBe(401);
  });
  it('reads the token issuer out of a Clerk publishable key', () => {
    const key = `pk_test_${Buffer.from('happy-cat-1.clerk.accounts.dev$').toString('base64')}`;
    expect(clerkIssuer(key)).toBe('https://happy-cat-1.clerk.accounts.dev');
    expect(clerkIssuer(undefined)).toBeNull();
  });
});

describe('finding a service', () => {
  it('searches, filters and shows the lowest price', async () => {
    const res = await request(app).get('/api/services').query({ q: 'TAP', city: 'Pune' });
    expect(res.body.map((s) => s.slug)).toEqual(['tap-installation', 'tap-repair']);
    const providers = await request(app).get('/api/services/tap-repair/providers').query({ city: 'Pune' });
    expect(res.body[1].fromPrice).toBe(Math.min(...providers.body.map((p) => p.price)));
    expect(res.body[1].providerCount).toBe(providers.body.length);
  });
  it('treats search text as text, not as a pattern', async () => {
    expect((await request(app).get('/api/services').query({ q: '%' })).body).toEqual([]);
  });
  it('sorts providers by price', async () => {
    const { body } = await request(app).get('/api/services/fan-repair/providers').query({ sort: 'price' });
    const prices = body.map((p) => p.price);
    expect(prices.length).toBeGreaterThan(4);
    expect(prices).toEqual(prices.toSorted((a, b) => a - b));
  });
  it('answers 404 and 400 for bad addresses', async () => {
    expect((await request(app).get('/api/services/nope')).status).toBe(404);
    expect((await request(app).get('/api/providers/abc')).status).toBe(404);
    expect((await request(app).get('/api/services/tap-repair/providers?date=soon')).status).toBe(400);
  });
});

describe('booking', () => {
  it('saves the booking and takes the time off the calendar', async () => {
    const slots = async () => (await request(app).get(`/api/providers/${provider}/availability`)
      .query({ service: 'tap-repair', date: day })).body.slots;
    expect(await slots()).toContain(at(10));
    expect((await book('ana')).status).toBe(201);
    expect(await slots()).not.toContain(at(10));
    const mine = await as('ana', 'get', '/bookings');
    expect(mine.body).toMatchObject([{ status: 'pending', startsAt: at(10), price: 150 }]);
  });

  it('lets exactly one of twenty simultaneous requests have the slot', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => book(`racer-${i}`)));
    const statuses = results.map((r) => r.status).toSorted();
    expect(statuses).toEqual([201, ...Array(19).fill(409)]);
  });

  it('settles bookings, moves and an acceptance that all want the same time', async () => {
    const { body: { id } } = await book('ana');
    const { body: { id: later } } = await book('ben', { startsAt: at(14) });
    const [accepted, moved, ...booked] = await Promise.all([
      as('pro', 'post', `/provider/bookings/${id}/accept`),
      as('ben', 'post', `/bookings/${later}/reschedule`, { startsAt: at(10) }),
      ...Array.from({ length: 10 }, (_, i) => book(`racer-${i}`)),
    ]);
    expect(accepted.status).toBe(200);
    expect([moved, ...booked].map((r) => r.status)).toEqual(Array(11).fill(409));
  });

  it('rejects times outside working hours, in the past and off the grid', async () => {
    for (const startsAt of [at(3), at(10, addDays(day, -30)), at(10, addDays(day, 60)), at(10.25)]) {
      expect((await book('ana', { startsAt })).status).toBe(400);
    }
  });

  it('ignores a price sent by the browser', async () => {
    await book('ana', { price: 1, price_inr: 1 });
    expect((await as('ana', 'get', '/bookings')).body[0].price).toBe(150);
  });

  it('checks the address, the phone number and that the provider does this work', async () => {
    expect((await book('ana', { phone: '12345' })).body.error).toMatch(/mobile number/);
    expect((await book('ana', { address: '' })).status).toBe(400);
    expect((await book('ana', { service: 'waxing' })).status).toBe(404);
    expect((await book('pro')).status).toBe(400);
  });

  it('frees the time after a cancellation', async () => {
    const { body } = await book('ana');
    expect((await as('ana', 'post', `/bookings/${body.id}/cancel`)).status).toBe(200);
    expect((await book('ben')).status).toBe(201);
    expect((await as('ana', 'post', `/bookings/${body.id}/cancel`)).status).toBe(409);
  });

  it('moves a booking, asks the provider again and refuses a taken time', async () => {
    const { body } = await book('ana');
    await book('ben', { startsAt: at(12) });
    await as('pro', 'post', `/provider/bookings/${body.id}/accept`);
    expect((await as('ana', 'post', `/bookings/${body.id}/reschedule`, { startsAt: at(12) })).status).toBe(409);
    const moved = await as('ana', 'post', `/bookings/${body.id}/reschedule`, { startsAt: at(14) });
    expect(moved.body.status).toBe('pending');
    expect((await book('cat')).status).toBe(201);
  });
});

describe('keeping people out of each other’s bookings', () => {
  it('hides a booking from other customers and other providers', async () => {
    const { body } = await book('ana');
    expect((await as('ben', 'get', '/bookings')).body).toEqual([]);
    expect((await as('ben', 'post', `/bookings/${body.id}/cancel`)).status).toBe(404);
    expect((await as('ben', 'post', `/bookings/${body.id}/reschedule`, { startsAt: at(15) })).status).toBe(404);
    expect((await as('other-pro', 'post', `/provider/bookings/${body.id}/accept`)).status).toBe(404);
    expect((await as('ana', 'get', '/provider/bookings')).status).toBe(403);
  });
  it('shares contact details with the provider only after they accept', async () => {
    const { body } = await book('ana');
    const seen = async () => (await as('pro', 'get', '/provider/bookings')).body[0];
    expect(await seen()).toMatchObject({ address: null, phone: null });
    await as('pro', 'post', `/provider/bookings/${body.id}/accept`);
    expect(await seen()).toMatchObject(CONTACT);
  });
});

describe('doing the job', () => {
  it('follows request, accept, complete, review', async () => {
    const { body: { id } } = await book('ana');
    const act = (action) => as('pro', 'post', `/provider/bookings/${id}/${action}`);
    const review = (rating = 5) => as('ana', 'post', `/bookings/${id}/review`, { rating, comment: 'Great' });

    expect((await act('complete')).status).toBe(409);
    expect((await act('accept')).status).toBe(200);
    expect((await act('accept')).status).toBe(409);
    expect((await act('complete')).body.error).toMatch(/once it has started/);
    expect((await review()).status).toBe(409);

    await moveToPast(id);
    expect((await act('complete')).status).toBe(200);
    expect((await review(6)).status).toBe(400);
    expect((await as('ben', 'post', `/bookings/${id}/review`, { rating: 1 })).status).toBe(404);
    expect((await review()).status).toBe(201);
    expect((await review()).status).toBe(409);
    expect((await as('ana', 'post', `/bookings/${id}/cancel`)).status).toBe(409);

    const profile = await request(app).get(`/api/providers/${provider}`);
    expect(profile.body).toMatchObject({ rating: 5, reviewCount: 1, jobsDone: 1 });
  });
  it('rejects unknown actions, including built-in object names', async () => {
    const { body } = await book('ana');
    for (const action of ['explode', 'constructor']) {
      expect((await as('pro', 'post', `/provider/bookings/${body.id}/${action}`)).status).toBe(404);
    }
  });
});

describe('messages and notifications', () => {
  const inbox = async (who) => (await as(who, 'get', '/notifications')).body;
  const say = (who, id, text) => as(who, 'post', `/bookings/${id}/messages`, { text });

  it('keeps one timeline that both sides see, and nobody else', async () => {
    const { body: { id } } = await book('ana');
    await as('pro', 'post', `/provider/bookings/${id}/accept`);
    expect((await say('pro', id, 'On my way')).status).toBe(201);
    expect((await say('ana', id, 'Thank you')).status).toBe(201);
    for (const [who, role] of [['ana', 'customer'], ['pro', 'provider']]) {
      const { body } = await as(who, 'get', `/bookings/${id}`);
      expect(body.role).toBe(role);
      expect(body.events.map((e) => e.body ?? e.kind)).toEqual(['requested', 'accepted', 'On my way', 'Thank you']);
    }
    expect((await as('ben', 'get', `/bookings/${id}`)).status).toBe(404);
    expect((await say('ben', id, 'Hello')).status).toBe(404);
    expect((await as('other-pro', 'get', `/bookings/${id}`)).status).toBe(404);
  });

  it('hides contact details on the booking page until the provider accepts', async () => {
    const { body: { id } } = await book('ana');
    expect((await as('pro', 'get', `/bookings/${id}`)).body).toMatchObject({ address: null, phone: null });
    expect((await as('ana', 'get', `/bookings/${id}`)).body).toMatchObject(CONTACT);
  });

  it('closes messages when a booking is cancelled, and refuses empty ones', async () => {
    const { body: { id } } = await book('ana');
    expect((await say('ana', id, '   ')).status).toBe(400);
    await as('ana', 'post', `/bookings/${id}/cancel`);
    expect((await say('ana', id, 'Wait')).status).toBe(409);
  });

  it('notifies the other side only, and clears when seen', async () => {
    await as('ana', 'post', '/notifications/seen');
    await as('pro', 'post', '/notifications/seen');
    const { body: { id } } = await book('ana');
    expect(await inbox('pro')).toMatchObject({ unread: 1, items: [{ kind: 'requested', bookingId: id }] });
    expect((await inbox('ana')).unread).toBe(0);
    await as('pro', 'post', `/provider/bookings/${id}/accept`);
    expect(await inbox('ana')).toMatchObject({ unread: 1, items: [{ kind: 'accepted', from: 'Test Provider' }] });
    await as('ana', 'post', '/notifications/seen');
    expect((await inbox('ana')).unread).toBe(0);
  });

  it('records nothing when a change is refused', async () => {
    const { body: { id } } = await book('ana');
    await as('pro', 'post', `/provider/bookings/${id}/accept`);
    await as('pro', 'post', `/provider/bookings/${id}/accept`);
    const { body } = await as('ana', 'get', `/bookings/${id}`);
    expect(body.events.map((e) => e.kind)).toEqual(['requested', 'accepted']);
  });
});

describe('replies to reviews', () => {
  it('are public, once per review, and only from the provider who did the job', async () => {
    const { body: { id } } = await book('ana');
    const reply = (who, text = 'Thank you, Ana.') => as(who, 'post', `/provider/bookings/${id}/reply`, { text });
    await as('pro', 'post', `/provider/bookings/${id}/accept`);
    expect((await reply('pro')).status).toBe(409); // nothing to reply to yet
    await moveToPast(id);
    await as('pro', 'post', `/provider/bookings/${id}/complete`);
    await as('ana', 'post', `/bookings/${id}/review`, { rating: 5 });

    expect((await as('pro', 'get', `/bookings/${id}`)).body.canReply).toBe(true);
    expect((await as('ana', 'get', `/bookings/${id}`)).body.canReply).toBe(false);
    expect((await reply('other-pro')).status).toBe(404);
    expect((await reply('ana')).status).toBe(403);
    expect((await reply('pro', '  ')).status).toBe(400);
    expect((await reply('pro')).status).toBe(201);
    expect((await reply('pro', 'Changed my mind')).status).toBe(409);

    const profile = await request(app).get(`/api/providers/${provider}`);
    expect(profile.body.reviews[0].reply).toBe('Thank you, Ana.');
    expect((await as('ana', 'get', '/notifications')).body.items[0]).toMatchObject({ kind: 'replied', bookingId: id });
  });
});

describe('search', () => {
  const search = (q) => request(app).get('/api/search').query({ q });

  it('finds services and providers by any part of the name, best matches first', async () => {
    const { body } = await search('TAP');
    expect(body.services.slice(0, 2).map((s) => s.slug).sort()).toEqual(['tap-installation', 'tap-repair']);
    expect((await search('test prov')).body.providers).toEqual([{ id: provider, name: 'Test Provider', area: 'Indiranagar', city: 'Bengaluru' }]);
  });

  it('treats special characters as plain text', async () => {
    for (const q of ['%', '_', "'; DROP TABLE users; --"]) {
      expect((await search(q)).body).toEqual({ services: [], providers: [] });
    }
    expect((await search('')).status).toBe(400);
  });
});

describe('saved providers', () => {
  it('are private, and saving twice is harmless', async () => {
    for (let i = 0; i < 2; i++) expect((await as('ana', 'put', `/favourites/${provider}`)).status).toBe(200);
    expect((await as('ana', 'get', '/favourites')).body.map((p) => p.id)).toEqual([provider]);
    expect((await as('ben', 'get', '/favourites')).body).toEqual([]);
    await as('ana', 'delete', `/favourites/${provider}`);
    expect((await as('ana', 'get', '/favourites')).body).toEqual([]);
    expect((await as('ana', 'put', '/favourites/99999999')).status).toBe(404);
  });
});

describe('provider settings', () => {
  const settings = {
    name: 'Other Provider', area: 'Jayanagar', bio: 'Fixes taps carefully and on time.', years: 4,
    workStart: 12, workEnd: 15, dayOff: null, timeOff: [], services: [{ slug: 'tap-repair', price: 300 }],
  };
  const save = (changes = {}, who = 'other-pro') => as(who, 'put', '/provider/profile', { ...settings, ...changes });
  const slots = async () => (await request(app).get(`/api/providers/${other}/availability`)
    .query({ service: 'tap-repair', date: day })).body.slots;

  it('change what customers can book', async () => {
    expect((await save()).status).toBe(200);
    expect(await slots()).toEqual([12, 12.5, 13, 13.5, 14, 14.5].map((h) => at(h)));
    expect((await book('ana', { providerId: other, startsAt: at(10) })).status).toBe(400);
    expect((await book('ana', { providerId: other, service: 'fan-repair', startsAt: at(12) })).status).toBe(404);
  });
  it('block a day off, but keep the price and time of existing bookings', async () => {
    await save();
    await book('ana', { providerId: other, startsAt: at(12) });
    await save({ timeOff: [day, day], services: [{ slug: 'tap-repair', price: 999 }] });
    expect(await slots()).toEqual([]);
    expect((await book('ben', { providerId: other, startsAt: at(13) })).status).toBe(400);
    expect((await as('ana', 'get', '/bookings')).body[0]).toMatchObject({ price: 300, startsAt: at(12) });
    expect((await as('other-pro', 'get', '/provider/profile')).body.timeOff).toEqual([day]);
  });
  it('reject hours that make no sense, repeats, and people who are not providers', async () => {
    expect((await save({ workStart: 15, workEnd: 12 })).status).toBe(400);
    expect((await save({ workStart: 3 })).status).toBe(400);
    expect((await save({ services: [settings.services[0], settings.services[0]] })).status).toBe(400);
    expect((await save({}, 'ana')).status).toBe(403);
  });
});

describe('earnings', () => {
  it('count completed jobs only', async () => {
    const done = await book('ana');
    await book('ben', { startsAt: at(12) });
    await as('pro', 'post', `/provider/bookings/${done.body.id}/accept`);
    await moveToPast(done.body.id);
    await as('pro', 'post', `/provider/bookings/${done.body.id}/complete`);
    const { body } = await as('pro', 'get', '/provider/insights');
    expect(body).toMatchObject({ earned: 150, completed: 1, repeatCustomers: 0, services: [{ name: 'Tap repair', earned: 150, jobs: 1 }] });
    expect(body.months).toHaveLength(6);
    expect(body.months.reduce((sum, m) => sum + m.earned, 0)).toBe(150);
    expect((await as('ana', 'get', '/provider/insights')).status).toBe(403);
  });
});

describe('demo accounts', () => {
  const demo = async (role) => (await request(app).post('/api/demo').send({ role })).body.token;
  const call = (token, method, path, body) =>
    request(app)[method](`/api${path}`).set('Authorization', `Bearer ${token}`).send(body);

  it('always start with something to accept, complete and review', async () => {
    const token = await demo('provider');
    const { body } = await call(token, 'get', '/provider/bookings');
    expect(body.some((b) => b.status === 'pending')).toBe(true);
    const due = body.find((b) => b.status === 'accepted' && new Date(b.startsAt) < new Date());
    expect((await call(token, 'post', `/provider/bookings/${due.id}/complete`)).status).toBe(200);
    const mine = await call(await demo('customer'), 'get', '/bookings');
    expect(mine.body.some((b) => b.status === 'completed' && !b.rating)).toBe(true);
  });
  it('never store what a visitor types', async () => {
    const token = await demo('customer');
    const res = await call(token, 'post', '/bookings', {
      providerId: provider, service: 'tap-repair', startsAt: at(16), address: 'My real home address', phone: '9811111111', notes: 'private',
    });
    expect(res.status).toBe(201);
    const { rows } = await db.query('SELECT address, phone, notes FROM bookings WHERE id = $1', [res.body.id]);
    expect(rows[0]).toEqual(DEMO_CONTACT);
  });
  it('can send ready-made messages only', async () => {
    const token = await demo('provider');
    const { body } = await call(token, 'get', '/provider/bookings');
    const { id } = body.find((b) => b.status === 'pending');
    expect((await call(token, 'post', `/bookings/${id}/messages`, { text: 'Anything I like' })).status).toBe(400);
    expect((await call(token, 'post', `/bookings/${id}/messages`, { text: 'I will be there on time.' })).status).toBe(201);
  });
  it('can change hours but not public text, and go back to normal at the next login', async () => {
    const token = await demo('provider');
    const before = (await call(token, 'get', '/provider/profile')).body;
    const res = await call(token, 'put', '/provider/profile', { ...before, name: 'Rude name', bio: 'Rude text, long enough to save.', workEnd: 11 });
    expect(res.status).toBe(200);
    expect((await call(token, 'get', '/provider/profile')).body).toMatchObject({ name: before.name, bio: before.bio, workEnd: 11 });
    await demo('customer');
    expect((await call(token, 'get', '/provider/profile')).body).toEqual(before);
  });
  it('can be switched off', async () => {
    const closed = createApp({ db, auth: createAuth({ demoEnabled: false }) });
    expect((await request(closed).post('/api/demo').send({ role: 'customer' })).status).toBe(404);
  });
});

describe('sample data', () => {
  it('is set up once, however many copies of the app start together', async () => {
    const url = process.env.TEST_DATABASE_URL;
    const count = 'SELECT (SELECT count(*) FROM providers WHERE is_sample)::int AS providers, (SELECT count(*) FROM services)::int AS services';
    const { rows: [before] } = await db.query(count);
    // Without a server each copy has its own memory, so there one restart is what can be checked.
    const copies = await Promise.all(Array.from({ length: url ? 5 : 1 }, () => (url ? openDb({ url }) : db)));
    await Promise.all(copies.map((copy) => seed(copy)));
    expect((await db.query(count)).rows).toEqual([before]);
    if (url) await Promise.all(copies.map((copy) => copy.close()));
  });

  it('adds nothing when refreshed twice', async () => {
    const count = async () => (await db.query('SELECT count(*)::int AS n FROM bookings')).rows[0].n;
    const before = await count();
    await refreshSampleSchedules(db);
    expect(await count()).toBe(before);
  });
});
