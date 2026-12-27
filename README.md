# Amara

A home-services marketplace. Customers compare providers by price, rating and the hours they are actually free, then request a time. Providers accept, decline and complete jobs from their own dashboard.

![Home page: search by service, city and date, with live availability underneath](docs/home.webp)

| Compare providers on one time scale | Pick a free time |
| --- | --- |
| ![Providers for fan repair with their day drawn as bars](docs/compare.webp) | ![Provider profile with a booking panel](docs/book.webp) |

![A provider's earnings by month and by service](docs/earnings.webp)

## Run it

You need Node 22.12 or newer. There is nothing else to set up.

```sh
npm install
npm run dev
```

Open http://localhost:5174 and choose **Try as a customer**. Open a second tab, log in and choose **Try as a provider** to answer the request. Each tab keeps its own session.

Interface changes appear straight away. Restart the command after changing files in `server/`.

## What it does

**For customers**

- Search services and providers from any page with Cmd/Ctrl+K, and sort providers by rating, price or first free time
- See each provider's day drawn to scale, with booked and free hours
- Request, move, cancel and review bookings, and book the same job again
- Message the provider, follow the booking's timeline, add it to a calendar and print a receipt
- Save providers for later

**For providers**

- Accept, decline, cancel and complete jobs, and reply once to each review
- Set working hours, prices, a weekly day off and blocked dates, which change what customers can book
- See earnings by month and by service

Both sides get notifications inside the app. Sign-up uses Clerk, and two demo accounts need no sign-up.

## How it is built

```mermaid
flowchart LR
  B[React app] -->|JSON over /api| E[Express API]
  B <-->|sign in| C[Clerk]
  E -->|public keys, to check tokens| C
  E --> P[(Postgres)]
```

| Part | Choice |
| --- | --- |
| Interface | React 19, React Router, plain CSS, Geist typeface, Lucide icons |
| API | Node, Express 5, zod for input checks |
| Data | Postgres, or PGlite (Postgres compiled to WebAssembly) when no server is configured |
| Tests | Vitest and Supertest for the API, Playwright and axe for the browser |

The code is in `server/` (API, schema and scheduling rules) and `src/` (pages, shared pieces in `ui/`, data loading in `lib/`).

## Decisions worth explaining

**Double booking is prevented by the database.** Checking for a free slot and then saving leaves a gap where two requests can both pass the check. A Postgres exclusion constraint in [`schema.sql`](server/schema.sql) refuses any booking whose time range overlaps another active booking for the same provider. A test sends 20 requests for one slot at the same moment and expects one success and 19 conflicts.

**Status changes are single updates.** The allowed starting states are part of the `UPDATE` itself, so two clicks at once cannot both succeed.

**One table feeds the timeline, the messages and the notifications.** Each change to a booking and the record of it are written in one SQL statement, so either both are saved or neither is.

**Updates are fetched, not pushed.** Open pages check for news every 8 to 20 seconds, only while the tab is in view. That works on serverless hosting, which cannot hold a connection open for live updates.

**Contact details are shared late.** A provider sees the address and phone number only while a job is accepted, not when it is requested and not after it is done.

**Other people's bookings look like they do not exist.** Ownership is part of every query, and a wrong id returns 404 rather than confirming the booking is there.

**Prices are never taken from the browser.** The server looks up the price and copies it onto the booking, so later price changes do not alter past bookings.

**Demo accounts are shared, so they store nothing personal.** The server replaces any address, phone number or note with sample text, and demo messages and replies come from a short fixed list.

**Times are always Indian time.** Bookings are stored as exact instants and shown in India Standard Time wherever the visitor is. The browser tests run in a New York time zone to keep that honest.

## Tests

```sh
npm run lint
npm test                 # API tests on the built-in database
npm run test:e2e         # browser tests; run "npx playwright install chromium" once first
```

Set `TEST_DATABASE_URL` to an empty Postgres database to run the API tests there. CI does this on every push.

## Put it online

**Vercel:** import the repository. [`vercel.json`](vercel.json) builds the pages and runs the API as a function. Add `DATABASE_URL` (a Postgres database such as Neon) and `DEMO_SECRET` in the project settings. Without a database the site still works, but bookings are kept in memory and reset whenever the function restarts.

**Any other Node host:** build with `npm ci && npm run build` and start with `npm start`, using the same two settings.

[`.env.example`](.env.example) lists every setting. The public Clerk key is in `.env.production`; replace it with your own if you fork this.

## Limits

- The database starts with sample providers and reviews. Online payment is not built in.
- Provider profiles are not checked by anyone.
- Notifications appear inside the app only, not by email or phone.

## Photos

All photos are in the public domain. Photographers and sources are listed in [`public/photos/CREDITS.md`](public/photos/CREDITS.md).
