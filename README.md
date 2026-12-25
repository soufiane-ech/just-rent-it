# Just Rent It

Rental marketplace and rental-business management platform for Morocco.

- **Marketplace (public):** guests browse and search equipment by category, city, price, dates and
  availability; customers send booking or quote requests to approved professional businesses.
- **Business area (`/pro`):** profile and verification, products, stock, calendar and blocks,
  requests, quotes, reservations, messages, reviews, analytics, subscription (inactive at launch).
- **Administration (`/admin`):** business and product moderation, reports, reviews, users,
  reservations lookup, categories and attributes, cities, subscription plans, audit log.

Languages: **French (default)**, **Arabic (RTL)**, English. Currency MAD, time zone Africa/Casablanca.
No online payment in V1: the business confirms, the customer pays the business directly.

## Stack

Next.js 16 (App Router, Server Components, Server Actions) · TypeScript · PostgreSQL 17 · Drizzle ORM ·
Better Auth (email/password, email verification, TOTP 2FA, optional Google) · next-intl · Tailwind CSS 4 ·
sharp · Vitest · Playwright. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start (local development, Windows/macOS/Linux, no Docker)

Requirements: Node.js 24+, npm.

```bash
npm install
cp .env.example .env.local          # then fill the secrets (see below)
npm run db:local                    # terminal 1 — local PostgreSQL 17 on 127.0.0.1:54329, keep it open
npm run db:migrate                  # terminal 2
npm run db:migrate -- --test        # test database (for npm run test)
npm run db:seed:reference           # cities, categories, attributes, default plan
npm run db:seed:dev                 # optional: FICTIONAL demo accounts and listings (prints the password once)
npm run dev                         # http://localhost:3000
```

`.env.local` for the local database (`npm run db:local` creates these dev-only roles):

```
DATABASE_URL=postgres://jri_app:local-app-dev-only@127.0.0.1:54329/jri_dev
DATABASE_MIGRATION_URL=postgres://jri_owner:local-owner-dev-only@127.0.0.1:54329/jri_dev
TEST_DATABASE_URL=postgres://jri_app:local-app-dev-only@127.0.0.1:54329/jri_test
TEST_DATABASE_MIGRATION_URL=postgres://jri_owner:local-owner-dev-only@127.0.0.1:54329/jri_test
```

Generate the other secrets with `openssl rand -base64 48` (or
`node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`).
Without SMTP settings, development emails are written to `storage/dev-mail/` (open the JSON files
to follow verification and reset links).

Demo accounts created by `npm run db:seed:dev` (same password for all, printed once — or set
`SEED_DEMO_PASSWORD` before seeding): `salma.demo@example.com`, `youssef.demo@example.com` (customers),
`karim.demo@example.com`, `nadia.demo@example.com` (approved businesses), `omar.demo@example.com`
(business pending review). No administrator is seeded: see `npm run admin:grant` below.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / run it (standalone server, see DEPLOYMENT) |
| `npm run lint` · `npm run typecheck` | ESLint · TypeScript |
| `npm run test` | Unit + integration tests (needs the test database) |
| `npm run test:e2e` | Playwright end-to-end tests (see [docs/TESTING.md](docs/TESTING.md)) |
| `npm run db:local` | Local PostgreSQL 17 without Docker (development only) |
| `npm run db:bootstrap` | One-time roles + database creation on a real PostgreSQL server |
| `npm run db:migrate [-- --test]` | Apply migrations (owner role) |
| `npm run db:generate -- --name <x>` | Generate a migration after a schema change |
| `npm run db:seed:reference` | Reference data (safe in production, idempotent) |
| `npm run db:seed:dev` | Fictional demo data (refuses production / non-local databases) |
| `npm run db:reset:dev -- --yes` | Empty the LOCAL dev database (refuses non-local hosts) |
| `npm run admin:grant -- <email> [--revoke]` | The only way to make (or remove) an administrator |

## Documentation

| Document | Content |
| --- | --- |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Product scope, roles, journeys, business rules |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Code organisation, request flow, key mechanisms |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, roles, triggers, RLS, migrations |
| [docs/SECURITY.md](docs/SECURITY.md) · [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) | Controls and threat analysis |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production setup, costs, backups, operations |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and how to run each suite |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Tokens, components, RTL and accessibility rules |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture decision records |
| [docs/ROADMAP.md](docs/ROADMAP.md) · [docs/PROGRESS.md](docs/PROGRESS.md) · [CHANGELOG.md](CHANGELOG.md) | Plan, status, history |
| [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md) | Original product specification |

Legal pages (terms, privacy, cookies...) are **drafts** that must be reviewed by a Moroccan lawyer
before launch (Law 09-08, CNDP).
