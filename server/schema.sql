-- Safe to run on every start: each statement is a no-op once applied.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id          SERIAL PRIMARY KEY,
  external_id TEXT NOT NULL UNIQUE,           -- Clerk user id, or "demo:…" / "sample:…"
  name        TEXT,
  is_demo     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INT  NOT NULL
);

CREATE TABLE IF NOT EXISTS services (
  slug          TEXT PRIMARY KEY,
  category_slug TEXT NOT NULL REFERENCES categories(slug),
  name          TEXT NOT NULL,
  description   TEXT NOT NULL,
  duration_min  INT  NOT NULL CHECK (duration_min > 0 AND duration_min % 30 = 0)
);

CREATE TABLE IF NOT EXISTS providers (
  id         SERIAL PRIMARY KEY,
  user_id    INT UNIQUE REFERENCES users(id),
  name       TEXT NOT NULL,
  city       TEXT NOT NULL,
  area       TEXT NOT NULL,
  bio        TEXT NOT NULL,
  years      INT  NOT NULL CHECK (years BETWEEN 0 AND 60),
  work_start INT  NOT NULL DEFAULT 9,         -- hours, India Standard Time
  work_end   INT  NOT NULL DEFAULT 18,
  day_off    INT  CHECK (day_off BETWEEN 0 AND 6), -- 0 = Sunday
  is_sample  BOOLEAN NOT NULL DEFAULT FALSE,
  CHECK (work_start >= 0 AND work_end <= 24 AND work_start < work_end)
);

-- Each provider sets their own price, which is what makes comparing useful.
CREATE TABLE IF NOT EXISTS provider_services (
  provider_id  INT  NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  service_slug TEXT NOT NULL REFERENCES services(slug),
  price_inr    INT  NOT NULL CHECK (price_inr > 0),
  PRIMARY KEY (provider_id, service_slug)
);

CREATE TABLE IF NOT EXISTS bookings (
  id           SERIAL PRIMARY KEY,
  customer_id  INT  NOT NULL REFERENCES users(id),
  provider_id  INT  NOT NULL REFERENCES providers(id),
  service_slug TEXT NOT NULL REFERENCES services(slug),
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','accepted','declined','cancelled','completed')),
  price_inr    INT  NOT NULL,                 -- copied at booking time, so later price changes don't rewrite history
  address      TEXT NOT NULL,
  phone        TEXT NOT NULL,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),

  -- The double-booking guard. Checking for a free slot in application code
  -- leaves a gap between the check and the insert; the database has no gap.
  CONSTRAINT no_overlapping_bookings EXCLUDE USING gist (
    provider_id WITH =,
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status IN ('pending','accepted'))
);
CREATE INDEX IF NOT EXISTS bookings_customer ON bookings (customer_id, starts_at);
CREATE INDEX IF NOT EXISTS bookings_provider ON bookings (provider_id, starts_at);

CREATE TABLE IF NOT EXISTS reviews (
  booking_id INT PRIMARY KEY REFERENCES bookings(id), -- one review per job
  rating     INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE VIEW provider_stats AS
SELECT p.id AS provider_id,
       round(avg(r.rating), 1)::float                              AS rating,
       count(r.booking_id)::int                                    AS review_count,
       (count(b.id) FILTER (WHERE b.status = 'completed'))::int    AS jobs_done
FROM providers p
LEFT JOIN bookings b ON b.provider_id = p.id
LEFT JOIN reviews  r ON r.booking_id = b.id
GROUP BY p.id;
