# Progress

_Last updated: 2026-12-26 (session 4)_

## Current status
**V1 release candidate, not deployed. Founders' decision (2026-12-26): no launch for now — nothing
that requires payment (hosting, domain, paid services) is to be set up until they decide to launch.**
Work continues locally only. All V1 modules are implemented and integrated; automated
checks pass (see Tests). Remaining work is founder-side launch preparation and the items under
"Remaining work".

## Completed
- Database: schema + migrations 0000–0002 (auth, reference, businesses, products, stock, requests,
  quotes, reservations, messaging, reviews, reports, notifications + email outbox, subscriptions,
  analytics, audit, rate limits); capacity trigger, tenant guards, RLS, append-only audit,
  least-privilege runtime role; retention jobs.
- Domain logic and services for every module; Server Actions with server-side authorization.
- Auth: email/password + verification, reset, TOTP 2FA (mandatory for admins), optional Google,
  sessions management, account deletion.
- Frontend: public marketplace, customer area, business area, administration; FR/AR(RTL)/EN
  dictionaries with identical keys; design system; SEO (canonical, hreflang, JSON-LD, sitemap, robots).
- Scripts: `db:local`, `db:bootstrap`, `db:migrate`, `db:seed:reference`, `db:seed:dev`,
  `db:reset:dev`, `admin:grant`, `start` (standalone launcher), i18n key extractor.
- Tests: unit, i18n, integration (real PostgreSQL), Playwright E2E (desktop + mobile, 3 locales,
  full customer journey, every dashboard page, admin 2FA enrolment).
- CI workflow (GitHub Actions) written.
- Documentation: README, ARCHITECTURE, DATABASE, SECURITY, THREAT_MODEL, DEPLOYMENT, TESTING,
  DESIGN_SYSTEM, DECISIONS, PRODUCT, ROADMAP, CHANGELOG.
- Security review done (results in SECURITY.md); fixes applied.

## Tests (2026-12-26)
| Check | Result |
| --- | --- |
| typecheck | pass |
| lint | pass, 0 warnings |
| unit + integration (`npm run test`) | 53/53 |
| E2E desktop | 14 passed, 1 skipped (mobile-only) |
| E2E mobile | 15/15 |
| production build | pass |
| server errors during E2E | 0 |

## Remaining work
- Founder side (see ROADMAP "Before public launch"): lawyer review + CNDP, hosting/domain/SMTP
  purchase, deployment, first admin, backup restore test, accessibility audit, penetration test.
- Not tested with real providers: SMTP, Google OAuth, S3 storage, restic backups; CI not yet run
  (no remote repository).
- E2E gaps: business onboarding → approval → publication through the UI, browser image upload,
  quote creation through the UI.

## Known issues
- `npm audit`: 4 moderate advisories in `drizzle-kit`'s dev-only esbuild (not shipped).
- The development machine has 8 GB RAM: run E2E one project at a time (`--project=desktop`, then
  `--project=mobile`).
- `npm run db:local` reports "already running" if a previous cluster is still up (expected).

## Blockers
None for development. Launch requires founder decisions and accounts (hosting, domain, SMTP, CNDP).

## Session 4 (founders' feedback)
- Founders' own logo integrated (from `historical/original-presentation.pptx`): `public/brand/`,
  favicons `src/app/icon.png`, `src/app/apple-icon.png`; colours unchanged.
- Favourite heart on product cards no longer covers the title (class conflict).
- Category grids balanced (home: one row of 7 on desktop, 4 + 3 centred on tablet; categories
  page: 4 + 3 centred).
- `cn()` now uses tailwind-merge (root cause of the heart bug and of an invisible CTA label).
- Footer lists up to 8 categories (Loisirs was missing).

## Exact next task
Wait for the founders' next review of the local platform. Launch preparation (hosting, domain,
SMTP, CNDP) is postponed by decision; an SVG version of the logo would sharpen it on large screens.
