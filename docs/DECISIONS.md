# Architecture decision records

Format: context → decision → consequences.

### ADR-001 — Single Next.js application (App Router, Server Actions)
A small team must ship marketplace, business back-office and admin in one codebase on a 100–300
MAD/month budget. **Decision:** one Next.js 16 app, server-rendered, mutations via Server Actions,
no separate API. **Consequences:** one deployable, no API versioning, SEO-friendly; a public API for
mobile apps would be added later.

### ADR-002 — PostgreSQL as the final authority
Overbooking and cross-tenant leaks are the costliest failures. **Decision:** enforce capacity with a
trigger + row lock + peak-allocation function, tenant consistency with triggers, private data with
RLS, audit as append-only; runtime role without DDL. **Consequences:** correctness even with bugs or
concurrency in the app; business rules partly live in SQL migrations (documented in DATABASE.md).

### ADR-003 — Drizzle ORM + SQL migrations
Typed queries with full SQL control (triggers, RLS, `FOR UPDATE`). Generated migrations plus custom
SQL migrations; forward-only.

### ADR-004 — Better Auth
Open-source, self-hosted, stores sessions in our database (immediate revocation), supports email
verification, TOTP 2FA and Google. No per-user SaaS cost, no data sent to a third party.

### ADR-005 — Integer centimes, UTC storage, Africa/Casablanca display
Avoids float errors and DST/offset bugs (Morocco changes offset around Ramadan).

### ADR-006 — next-intl with locale prefix (fr default, ar RTL, en)
SEO-friendly URLs with hreflang; one dictionary per language with a static extractor test so no key
is missing.

### ADR-007 — Local PostgreSQL without Docker for development
Docker Desktop does not run on the founders' machine. `embedded-postgres` runs the official
PostgreSQL 17 binaries; production uses a normal PostgreSQL install.

### ADR-008 — Single VPS + Caddy for launch
Cheapest reliable option within budget; automatic HTTPS; storage driver abstraction keeps the path
to S3-compatible storage and a separate database open.

### ADR-009 — No payments, subscriptions modelled but inactive
Master prompt: no integrated payment in V1. Plans and subscriptions exist (default free plan),
`FEATURE_MONETIZATION=false` hides commercial offers.

### ADR-010 — Images re-encoded at upload, no runtime optimiser
sharp re-encodes to WebP variants once (removes metadata and malicious payloads); `next/image`
optimisation is disabled to save CPU on a small VPS.

### ADR-011 — Email outbox
Emails are queued in the same transaction as the notification and sent after commit, with retries
by the cron job: no lost or phantom emails when a transaction fails.

### ADR-012 — Standalone output started by a small launcher
`output: "standalone"` keeps the server small; `scripts/start-standalone.mjs` copies static assets
and starts it, so `npm start`, E2E tests and systemd run the same thing.
