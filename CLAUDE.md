# Just Rent It — development instructions

Rental marketplace + rental-business management platform for Morocco (FR default, AR RTL, EN).
Product specification: `docs/MASTER_PROMPT.md`. Read `docs/PROGRESS.md` first in every session.

## Stack
Next.js 16 App Router (TypeScript, Server Components + Server Actions) · PostgreSQL 17 · Drizzle ORM ·
Better Auth (email/password + TOTP 2FA, optional Google) · next-intl · Tailwind CSS 4 · sharp · Vitest · Playwright.

## Commands
- `npm run db:local` — local PostgreSQL 17 (no Docker) on 127.0.0.1:54329 (keep running)
- `npm run db:migrate` / `npm run db:migrate -- --test` — apply migrations (owner role)
- `npm run db:seed:reference` — cities, categories, default plan (safe for production)
- `npm run db:seed:dev` — FICTIONAL demo data (refuses to run in production)
- `npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck`
- `npm run test` (unit + integration on `jri_test`) · `npm run test:e2e` (Playwright)
- `npm run admin:grant -- <email>` — the ONLY way to create an administrator
- `npm run db:reset:dev -- --yes` — empty the LOCAL dev database · `npm run db:bootstrap` — roles + DB on a real server
- `npm start` — run the standalone production build (`scripts/start-standalone.mjs`)
- CLI scripts importing server modules run with `tsx --tsconfig tsconfig.scripts.json` (stubs `server-only`)
- E2E setup and the local-testing switches (`JRI_ALLOW_HTTP`, `JRI_ALLOW_DEV_MAIL`): docs/TESTING.md

## Rules (non-negotiable)
- Code, docs, commits in English. Talk to the founders in French.
- All UI text goes through `messages/{fr,ar,en}.json` (keys must stay identical — unit test enforces it).
- Authorization is server-side: resolve identity with `getViewer()` / `requireBusinessForAction()` /
  `requireAdminForAction()` (src/server/auth/session.ts). Never trust client-provided ids, roles, prices, statuses.
- Tenant isolation: every business query filters by the business id from the server-side membership.
- RLS-protected tables (conversations, conversation_participants, messages, notifications,
  verification_documents) must be accessed through `withRls()` / `applyRls()`.
- Status changes go through `src/domain/state-machines.ts` + guarded `UPDATE ... WHERE status = <from>`.
- Stock allocation only via `createReservationTx()`; the DB trigger is the final authority on capacity.
- Money = integer centimes (MAD). Times stored UTC, displayed in Africa/Casablanca (`src/domain/time.ts`).
- Schema changes: edit `src/server/db/schema/*`, run `npx drizzle-kit generate --name <x>`; custom SQL
  (triggers, RLS) in `drizzle/*_custom.sql` style migrations. Never hand-edit production schemas.
- Never commit `.env*` files, never log secrets/tokens/message bodies, no fake data in production.
- Never pass component references (e.g. lucide icons) from server to client components: pass elements.
- Keep `docs/PROGRESS.md` up to date after each milestone.
