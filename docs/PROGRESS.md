# Progress

_Last updated: 2026-12-25 (session 1)_

## Completed
- Workspace organised (`docs/MASTER_PROMPT.md`, `historical/` originals). Stack selected (see DECISIONS.md).
- Local PostgreSQL 17 without Docker (`npm run db:local`, UTF-8 cluster) — Docker Desktop does not start on this machine.
- Database schema + migrations 0000–0002: auth, catalog, businesses, products, inventory, requests,
  quotes, reservations, messaging, reviews, reports, notifications (+ email outbox), subscriptions,
  analytics, audit, rate limits.
- DB-level rules: capacity trigger (peak allocation, row lock), capacity-reduction guard, cross-business
  item guard, append-only audit, RLS on private tables, least-privilege app role.
- Domain logic: money, pricing estimate, time zones, interval validation, availability, state machines,
  attributes, permissions, multilingual normalisation.
- Services: catalog, businesses, products, search, availability, requests, quotes, reservations, messaging,
  notifications/outbox, reviews, reports, favorites, account deletion, admin users, subscriptions,
  analytics, maintenance (cron).
- Better Auth configuration (email verification, reset, 2FA, rate limits, ban hooks).

## In progress
- Frontend (design system, i18n dictionaries, public marketplace, dashboards).

## Tests
- `tests/unit/domain.test.ts` — 21 passed.
- `tests/integration/*.test.ts` — 20 passed (concurrency, isolation, RLS, transitions, reviews, audit).

## Known issues / blockers
- Docker unavailable locally → embedded PostgreSQL used for dev/test (production uses a real PostgreSQL).
- `npm audit`: 4 moderate advisories in drizzle-kit's dev-only esbuild (not shipped to production).

## Next task
Build i18n routing + design system + layout, then public pages.
