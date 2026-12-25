# Testing

| Suite | Tool | Location | What it proves |
| --- | --- | --- | --- |
| Unit | Vitest | `tests/unit/domain.test.ts` | Money, pricing estimates, time zones and interval rules, availability, state machines, permissions, attributes |
| i18n | Vitest | `tests/unit/i18n.test.ts` | FR/AR/EN key parity, ICU syntax and identical placeholders, every key used in code exists, placeholders passed, error and validation codes translated, email templates complete |
| Integration | Vitest + real PostgreSQL (`jri_test`) | `tests/integration/*.test.ts` | Concurrent reservations never overbook (DB trigger), capacity guards, tenant isolation, RLS on private tables, state transitions, reviews rules, append-only audit, authorization of services |
| End-to-end | Playwright (Chromium, desktop 1280×800 and Pixel 7) | `tests/e2e/*.spec.ts` | Public pages in FR/AR/EN (lang/dir, no horizontal overflow, SEO structured data), search, guest CTA, private-area redirects, 404, mobile menu; full customer journey (sign-up → email verification → sign-in → booking request); every page of the customer, business and admin areas (admin with real TOTP enrolment) |
| Static | ESLint, TypeScript | — | `npm run lint`, `npm run typecheck` |

## Unit + integration

```bash
npm run db:local                 # if not already running
npm run db:migrate -- --test
npm run test                     # or test:unit / test:integration
```

The integration tests use `TEST_DATABASE_URL` / `TEST_DATABASE_MIGRATION_URL` and create their own
fixtures (`tests/support/factories.ts`).

## End-to-end

E2E runs against a **production build** backed by the local dev database with fictional demo data.

```bash
# 1. demo data with a known password (local only)
npm run db:reset:dev -- --yes && npm run db:seed:reference
SEED_DEMO_PASSWORD='<choose-one>' npm run db:seed:dev
npm run admin:grant -- youssef.demo@example.com

# 2. build and start (http on localhost is allowed only with these local-testing switches)
npm run build
APP_URL=http://127.0.0.1:3100 PORT=3100 HOSTNAME=127.0.0.1 JRI_ALLOW_HTTP=true JRI_ALLOW_DEV_MAIL=true \
  node --env-file=.env.local scripts/start-standalone.mjs

# 3. in another terminal
E2E_BASE_URL=http://127.0.0.1:3100 E2E_DEMO_PASSWORD='<same>' npm run test:e2e
# one viewport at a time on low-memory machines: add --project=desktop or --project=mobile
```

The admin test enrols TOTP through the UI on its first run and stores the secret in
`storage/e2e/admin-totp.json` (git-ignored) for later runs. Emails are read from `storage/dev-mail/`.

## Results (2026-12-26)

| Check | Result |
| --- | --- |
| `npm run typecheck` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm run test` | 53/53 pass (4 files) |
| `npm run test:e2e` desktop | 14 pass, 1 skipped (mobile-only test) |
| `npm run test:e2e` mobile | 15/15 pass |
| `npm run build` | pass |
| Server errors logged during E2E | 0 |

## Not covered by automated tests

Real SMTP delivery, Google OAuth, S3 storage, the business onboarding → admin approval → publication
flow through the UI (covered by services and seed, not by E2E), image upload through the browser,
quote creation through the UI, cron jobs in a running server (covered as functions), browsers other
than Chromium, assistive-technology testing (WCAG 2.2 AA is targeted but not audited).
