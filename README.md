# Leben in Deutschland — Trainer

PWA for learning all 300 general + 160 state questions of the German citizenship test: Duolingo-style lessons,
mock exam, flashcards, personal dictionary, leaderboard, streaks, long-press translation (7 UI languages) and a
live classroom test run by a teacher. Built on Cloudflare Pages, Workers, D1, Durable Objects and Workers AI.

- App: https://lid-dframe.pages.dev
- Admin panel (installable PWA for phone and desktop, password): https://lid-dframe-admin.pages.dev

## Repository layout (npm workspaces)

```
apps/
  web/        learner PWA (React + Vite) and its Pages Functions entry (functions/api → @lid/api)
  admin/      admin panel PWA, a separate site (React + Vite) with its own Pages Functions (→ @lid/api/admin)
  live/       Worker hosting the live-test Durable Object (WebSockets with hibernation)
packages/
  api/        Hono API: routes, admin routes, Drizzle schema, Zod validation, D1 migrations, bundled catalogue data
  shared/     code used everywhere: constants, dates, topics, live-test protocol
scripts/      data import, local dev stack, AI cache prewarm, build version stamp
tests/        API + security regression checks, live-test end-to-end checks
```

Inside `apps/web/src`: `app/` (routing), `features/<screen>/`, `components/`, `lib/` (store, offline sync, API
client, caches, live socket, PWA updates), `i18n/`. Client imports use `@/…` and `@lid/shared/…`.

## Develop

```sh
npm install
npm run dev:local      # builds, then runs web :8788, admin :8789 and the live worker :8790 on one local D1
npm run dev            # Vite with HMR for the web app (:5173, proxies /api to :8788)
npm test               # API + live-test checks against the local stack
npm run typecheck      # all workspaces
```

Local admin password: `local-admin-password` (or set `ADMIN_PASSWORD`). Workers AI has no local mode, so AI
translations answer 503 locally.

Schema changes: edit `packages/api/src/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate:local`.

## Deploy

```sh
npm run deploy         # live worker → remote migrations → web → admin
```

First-time admin setup: `npx wrangler pages secret put ADMIN_PASSWORD --project-name lid-dframe-admin`.
Optional: `node scripts/prewarm.mjs https://lid-dframe.pages.dev --hints` pre-generates all AI translations/hints.

Every build is stamped with the package version, commit and build time (shown in Profile → About and in the admin
sidebar, in the viewer's local time).

## How it works

- **Accounts** are generated on the device (UUID + 256-bit secret); the server stores only a SHA-256 of the secret.
  The recovery code moves an account to another device. Roles (`student`/`teacher`) and bans are set in the admin.
- **Answers** are queued offline and uploaded in batches with client ids (idempotent). Correctness is decided by the
  server. Only the first attempt per question per day counts for the leaderboard (no farming by retrying).
- **Live test**: every open app holds one WebSocket to a single Durable Object room (hibernation: idle sockets cost
  nothing). The teacher picks questions; students vote; results are logged to D1 (`live_rounds`).
- **Admin sessions** are HMAC-signed with the admin password, last 30 days and are renewed (header
  `X-Admin-Token`) while used, so the installed admin app stays signed in. Changing the password signs out every device.
- **AI** (word/question translations, memory hints) is generated once per key, cached in D1 and on the device,
  limited per IP and globally per day.
- **Updates**: the app checks for a new version every 5 minutes and when reopened, offers "Update", and applies it
  silently when the app goes to the background — never during a lesson, exam or live test.
- **Numbering**: Settings can switch to the older catalogue numbering (2013/2014 printouts), including answer order.
- **Security**: Zod validation, 32 KB body limit, rate limits (sign-up, AI, live connects, admin login), CSP,
  bidi-safe names, GDPR account deletion, constant-time secret checks. See `tests/api-smoke.mjs`.

## Capacity

Estimates for typical use (≈30 answers, a few app opens and one leaderboard view per active user per day).

| Resource | Use per daily active user | Free plan limit | ≈ users/day on Free | Workers Paid ($5/mo) |
|---|---|---|---|---|
| Functions requests | ~20 | 100 000 / day | ~5 000 | 10 M / month included (~15 000/day) |
| D1 rows written | ~120 (answers + indexes) | 100 000 / day | **~800** | 50 M / month (~13 000/day) |
| D1 rows read | ~1–3 k (leaderboard rank, syncs) | 5 M / day | ~2 000–5 000 | 25 B / month |
| D1 storage | ~30 KB / month of learning | 500 MB per DB (Free) | ~15 000 user-months | 10 GB per DB |
| Durable Object | 1 room, ≤ 1 000 sockets | 100 000 req / day | 1 000 online at once | same cap (code) |
| Workers AI | 0 after prewarm | 10 000 neurons / day | ~1 000 new word lookups/day | ≈ $9 one-off to prewarm all |

So on the free plan the first limit is **D1 writes at roughly 800 active learners per day**; with Workers Paid the
service handles roughly **10–15 thousand daily learners** and **1 000 people online in a live test at once**.

To grow beyond that:

1. **Workers Paid plan** as soon as daily learners pass a few hundred (removes the write ceiling, 30 s CPU).
2. **Live rooms per class** (join code or class groups): one Durable Object per class instead of one global room
   removes the 1 000-socket cap and isolates classes; connect the socket only while a test is running.
3. **Leaderboard table** maintained on write (or by a Cron Trigger) instead of scanning users per request.
4. **Answer compaction**: a monthly Cron Trigger folding answers older than ~90 days into per-question aggregates
   keeps storage and `/progress` small.
5. **Custom domain**: WAF rate-limiting rules, Turnstile on sign-up, and a working edge cache.
6. **Prewarm AI** once (`scripts/prewarm.mjs`) so runtime AI usage is ~0; a smaller model for word lookups.
7. **Observability**: Workers Logs + alerts on D1/AI usage; D1 Time Travel for backups.

## Data & licences

Questions: official BAMF catalogue (Stand 07.05.2025), structured data and en/uk/ar translations from
[leben-in-deutschland/leben-in-deutschland-app](https://github.com/leben-in-deutschland/leben-in-deutschland-app)
(MIT). Topic structure after the LpB BW "Lernkarten-Übersicht"; old numbering from EinbTestV Anlage 1. Answers were
cross-checked against the official solution list (LpB BW Lernkarten 2024): 300/300 match. Details:
`apps/web/public/licenses.txt`.
