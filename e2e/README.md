# E2E tests

Playwright suite covering critical public flows (smoke, auth scaffolding, mentora discovery). Runs against a live deployment via `E2E_BASE_URL`.

## Run

```bash
# default target: https://dig-black.vercel.app
npm run test:e2e

# against a Vercel preview
E2E_BASE_URL=https://dig-git-<branch>-<owner>.vercel.app npm run test:e2e

# against local `next start`
E2E_BASE_URL=http://localhost:3000 npm run test:e2e
```

For local runs, point the Next.js server at the dedicated test database before
starting it. Playwright does not submit forms, but the application still reads
from Postgres; inheriting `DATABASE_URL` from `.env` can make the local smoke
run hit a development database or fail when that database has not received the
latest migrations.

```powershell
npm run test:db:up
$env:DATABASE_URL = 'postgresql://test:test@localhost:54329/digizelle_test'
$env:DATABASE_URL_TEST = $env:DATABASE_URL
npx prisma migrate deploy
npm run build:ci
npm start -- --port 3100
# In another terminal:
$env:E2E_BASE_URL = 'http://127.0.0.1:3100'
$env:CI = 'true' # Use two Chromium workers on resource-limited machines.
npm run test:e2e
```

## What's covered

| Spec | What it asserts |
| --- | --- |
| `smoke.spec.ts` | 11 public paths return < 500, have a non-empty `<title>`, and don't log console errors. Cookie banner appears on first visit. |
| `auth.spec.ts` | `/login` renders email + password fields + an OAuth button, shows validation on empty submit. `/contact` renders the form. |
| `mentora-discovery.spec.ts` | `/mentora` advertises mentorship + the body contains mentor cards. |
| `authenticated-account.spec.ts` | With an explicitly seeded local test account, signs in and opens `/account/settings` on desktop and mobile. |
| `mentora-request.spec.ts` | Signs in as a synthetic mentee, opens a synthetic mentor profile, and submits a request in the disposable test DB. |

## What's NOT covered (deliberate)

- Mutating authenticated flows against shared/live targets — the request journey requires localhost and uses only the disposable `_test` database.
- Mutating authenticated product flows — the local test account has no mentor/mentee profile; this test only reads account settings after sign-in.
- The video-recording suite under `demo/` is a separate harness (different config, different output).

## Adding tests

- Keep each spec readable from top to bottom. No shared module helpers across specs unless duplication actually starts hurting.
- Don't click `button[type="submit"]` unless the test is opted in to writing — assert the form's _appearance_ instead.
- Filter expected console noise (Sentry init, hydration warnings on streamed responses) — every flake erodes the suite's signal.

## Authenticated local test

These tests are restricted to `localhost` and the seed script refuses any database
whose name does not end in `_test`. It is safe to run against the disposable
Docker database; do not set these variables when targeting a shared deployment.

```powershell
npm run test:db:up
$env:DATABASE_URL_TEST = 'postgresql://test:test@localhost:54329/digizelle_test'
$env:DATABASE_URL = $env:DATABASE_URL_TEST
$env:DIRECT_URL = $env:DATABASE_URL_TEST
npx prisma migrate deploy
$env:E2E_TEST_PASSWORD = 'LocalE2EOnly-ChangeMe-2026'
npm run seed:e2e
npm run build:ci
npm start -- --port 3100
# In another terminal, with the same test-only variables:
$env:E2E_BASE_URL = 'http://127.0.0.1:3100'
npm run test:e2e
```

`E2E_TEST_EMAIL` defaults to `e2e.mentee@digizelle.test`; override it only
with another address in that reserved test domain. The test password is read
from the environment and is never written to the repository.
