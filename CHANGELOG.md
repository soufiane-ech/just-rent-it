# Changelog

## [0.1.0] — 2026-12-26 — V1 release candidate (not deployed)

### Added
- Public marketplace (FR default, AR RTL, EN): home, search with filters and live availability,
  categories and city landings, product and business pages, guides, legal drafts, sitemap, robots.
- Accounts: email/password with verification, password reset, TOTP 2FA, optional Google, sessions
  management, account deletion.
- Customer area: requests, quotes, reservations, messages, favorites, notifications, reviews, reports.
- Business area: onboarding and verification documents, products with images and attributes, stock,
  availability blocks, calendar, requests, quotes, reservations, messages, reviews, analytics,
  subscription (free launch plan).
- Administration: moderation of businesses, products, reviews and reports; users; reservations;
  categories and attributes; cities; plans; audit log.
- Database: schema, migrations, capacity trigger, tenant guards, RLS, append-only audit, retention jobs.
- Tooling: local PostgreSQL without Docker, bootstrap/migrate/seed/reset/admin scripts, standalone
  launcher, unit/integration/E2E tests, CI workflow, documentation.

### Fixed (release hardening)
- Search without keyword and category landings failed (`ORDER BY 0`).
- Legal pages failed at runtime (static params with a cookie-reading layout).
- Every signed-in dashboard page failed (icon components passed to a client component).
- Session rotation after 2FA activation / password change redirected users unexpectedly.
- Standalone build included local runtime data (dev-mail with tokens).
- Spoofable client IP in Better Auth rate limiting; local-testing switches usable in production.
