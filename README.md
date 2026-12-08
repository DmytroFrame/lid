# Leben in Deutschland — Trainer

PWA and native app (iOS + Android) for learning all 300 general + 160 state questions of the German citizenship test (*Leben in Deutschland* /
*Einbürgerungstest*): Duolingo-style lessons, mock exam, flashcards, personal dictionary, leaderboard, streaks,
push reminders, long-press translation (7 interface languages) and a live classroom test run by a teacher.
Built on Cloudflare Pages, Workers, D1, Durable Objects and Workers AI — it runs on the free plan.

- App: https://lid-dframe.pages.dev
- Admin panel (installable PWA for phone and desktop, password): https://lid-dframe-admin.pages.dev

## Repository layout (npm workspaces)

```
apps/
  web/        learner PWA (React + Vite) and its Pages Functions entry (functions/api → @lid/api)
  admin/      admin panel PWA, a separate site (React + Vite) with its own Pages Functions (→ @lid/api/admin)
  live/       Worker: live-test Durable Object (WebSockets with hibernation) and push notification delivery
  mobile/     native app: bare React Native (no Expo), New Architecture + Hermes, same logic as the web app
packages/
  api/        Hono API: routes, admin routes, Drizzle schema, Zod validation, D1 migrations, bundled catalogue data
  core/       client logic shared by web and mobile: Zustand store, offline sync, API client, live socket,
              learning, i18n, TanStack Query hooks — talks to the host only through a Platform adapter
  tokens/     design tokens (colours, spacing, type) mirrored from the web CSS for the native app
  shared/     code used everywhere: constants, dates, topics, live-test protocol
scripts/      data import, local dev stack, AI cache prewarm, build version stamp
tests/        push unit checks, API + security regression checks, live-test / admin / push end-to-end checks
```

Inside `apps/web/src`: `app/` (routing), `features/<screen>/`, `components/`, `lib/` (platform adapter, push, PWA
updates, haptics), `i18n/`. Learning logic lives in `@lid/core/*`: both apps call `initCore(platform)` at start
(`apps/web/src/lib/platform.ts` = localStorage/fetch/visibility, `apps/mobile/src/platform.ts` = MMKV, NetInfo,
AppState, bundled data). `packages/core` compiles without DOM types, so browser globals can't leak into it.

## Develop

```sh
npm install
npm run dev:local      # builds, then runs web :8788, admin :8789 and the live worker :8790 on one local D1
npm run dev            # Vite with HMR for the web app (:5173, proxies /api to :8788)
npm test               # push unit checks, then API + live-test checks against the local stack (resets local rate limits)
npm test -w @lid/core  # unit tests of the shared client logic (vitest, no browser or device needed)
npm run typecheck      # all workspaces
```

Local admin password: `local-admin-password` (or set `ADMIN_PASSWORD`). Workers AI has no local mode, so AI
translations answer 503 locally. A local VAPID key for push is generated on first start (`apps/live/.dev.vars`);
run the reminder cron by hand with `curl "http://localhost:8790/__scheduled?cron=*/15+*+*+*+*"`.

Mobile (`apps/mobile`, needs Xcode and/or Android Studio + JDK 17):

```sh
npm run pods -w @lid/mobile      # once, and after native dependency changes
npm run start -w @lid/mobile     # Metro
npm run ios -w @lid/mobile       # or: npm run android -w @lid/mobile
npm run gen-data -w @lid/mobile  # after the question data or images in apps/web/public change
```

The app talks to the production API (`apiBase` in `apps/mobile/src/platform.ts`). Native push needs a Firebase
project (see *Your own deployment*); without it the app works, just without notifications. If Xcode hangs on
simulator commands after an update, run `sudo xcodebuild -runFirstLaunch` once.

Schema changes: edit `packages/api/src/db/schema.ts`, run `npm run db:generate`, then `npm run db:migrate:local`.

## Deploy

```sh
npm run deploy         # live worker → remote migrations → web → admin
```

### Your own deployment

1. `npx wrangler d1 create lid-db` and put the new `database_id` into the three `wrangler.toml` files
   (`apps/web`, `apps/admin`, `apps/live`). Change the project names and `APP_URL` if you like.
2. Secrets:
   ```sh
   npx wrangler pages secret put ADMIN_PASSWORD --project-name lid-dframe-admin   # 12+ characters
   node -e "crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']).then(k=>crypto.subtle.exportKey('jwk',k.privateKey)).then(j=>console.log(JSON.stringify(j)))" \
     | npx wrangler secret put VAPID_PRIVATE_JWK --name lid-live                    # push notifications
   ```
   Keep the VAPID key: replacing it invalidates every existing push subscription.
3. Optional, for the native app (Android and iOS, both through Firebase Cloud Messaging HTTP v1):
   1. Create a project in the [Firebase console](https://console.firebase.google.com/) and add an Android app and
      an iOS app with the native app's package name / bundle id (their `google-services.json` /
      `GoogleService-Info.plist` belong to the mobile app, not to this repo).
   2. iOS: in the Apple Developer account create an APNs authentication key (`.p8`), then upload it under Project
      settings → Cloud Messaging → Apple app configuration, with its Key ID and your Team ID.
   3. Project settings → Service accounts → Generate new private key downloads a JSON file (`project_id`,
      `client_email`, `private_key`, …). Store it as a secret of the live worker and delete the download:
      ```sh
      npx wrangler secret put FCM_SERVICE_ACCOUNT --name lid-live < path/to/service-account.json
      ```
   Without it the app keeps working: native devices still register, but they are skipped when sending (counted as
   failed in the admin log). The worker only ever calls `oauth2.googleapis.com` and `fcm.googleapis.com` for
   native delivery. Never commit the JSON file.
4. `npm run deploy`.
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
- **Notifications** (Web Push with VAPID and `aes128gcm` encryption written on Web Crypto, `apps/live/src/webpush.ts`):
  a cron every 15 minutes sends the daily reminder (time chosen per device) and Duolingo-style streak alerts at
  19:00 and 22:30 in each device's own time zone, only while today's goal isn't reached and at most one of each per
  day. When a teacher starts a live test, students who are not in the app get an alert (once per teacher per 20
  min). Admins can broadcast a message. Delivery runs in the Durable Object's alarm in slices of 40, which keeps
  each invocation under the free plan's 50-subrequest limit; subscriptions the push service reports gone are
  deleted. Only known push-service hosts are accepted as endpoints. On iPhone, Web Push works only for the app
  added to the Home Screen (iOS 16.4+); the app explains this. The native app registers its FCM token instead
  (`PUT /api/push/native`), and the same jobs reach it through FCM HTTP v1 (`apps/live/src/fcm.ts`: service-account
  JWT → OAuth token, cached in the Durable Object until shortly before it expires).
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
| Push cron (D1 reads) | 96 per subscribed device | part of the 5 M reads | ~50 000 subscribed devices | same |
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
8. **Push at scale**: past a few thousand subscribed devices, select only devices whose slot is due (store the next
   due time per device) instead of scanning all of them every 15 minutes, and fan out with Queues.

## Data & licences

Code: [MIT](LICENSE).

Questions: official BAMF catalogue (Stand 07.05.2025), structured data and en/uk/ar translations from
[leben-in-deutschland/leben-in-deutschland-app](https://github.com/leben-in-deutschland/leben-in-deutschland-app)
(MIT). Topic structure after the LpB BW "Lernkarten-Übersicht"; old numbering from EinbTestV Anlage 1. Answers were
cross-checked against the official solution list (LpB BW Lernkarten 2024): 300/300 match. Details:
`apps/web/public/licenses.txt`.
