# Architecture

## Overview

A single Next.js 16 application (App Router) renders every page on the server and handles every
mutation through Server Actions. PostgreSQL 17 holds all state; the database itself enforces the
rules that must never be broken (stock capacity, tenant consistency, private-data visibility,
append-only audit). There is no separate API server and no client-side data store.

```
Browser ──HTTPS──> Caddy (TLS, real client IP) ──> Next.js standalone server (Node 24)
                                                     ├─ src/proxy.ts       locale routing, CSP nonce, security headers
                                                     ├─ Server Components  read through services
                                                     ├─ Server Actions     validate → authorize → service → audit
                                                     ├─ /api/*             health, availability, tracking, cron, admin documents
                                                     └─ /media/*           public images (local storage driver)
                                                   PostgreSQL 17  (runtime role jri_app: DML only + RLS)
                                                   SMTP provider  (transactional emails via outbox)
                                                   Disk or S3-compatible storage (images, private PDFs)
System timer ── POST /api/cron (Bearer CRON_SECRET) ── maintenance jobs
```

## Source layout

| Path | Role |
| --- | --- |
| `src/app/[locale]/(site)` | Public marketplace: home, search, categories and landings, products, businesses, legal, guides |
| `src/app/[locale]/auth` | Sign-in/up, verification, password reset, 2FA challenge |
| `src/app/[locale]/account` | Customer area |
| `src/app/[locale]/pro` | Business area (onboarding, products, calendar, requests, quotes, reservations, messages...) |
| `src/app/[locale]/admin` | Administration (admin role + 2FA) |
| `src/app/api` | `health`, `availability` (live check), `track` (analytics), `cron`, `admin/documents/[id]` (signed private download), `auth/[...all]` (Better Auth) |
| `src/app/sitemap.ts`, `robots.ts` | SEO, dynamic |
| `src/proxy.ts` | Middleware: next-intl locale routing, per-request CSP nonce |
| `src/domain/*` | Pure business logic, no I/O: money, pricing estimate, time zone & interval rules, availability, **state machines**, permissions, attributes, reviews window |
| `src/server/services/*` | Use cases, one file per area; the only code that talks to the database |
| `src/server/auth/*` | Better Auth configuration; `session.ts` resolves the viewer (`getViewer`, `requireViewer`, `requireBusinessForAction`, `requireAdminForAction`) |
| `src/server/db/*` | Drizzle schema, client, `withRls()` / `applyRls()` |
| `src/server/actions/run.ts` | `runAction()`: uniform error mapping for Server Actions (`ActionState`) |
| `src/server/email/*` | Mailer (SMTP or dev outbox) and localized templates |
| `src/server/storage/*` | Local / S3 drivers, image re-encoding with sharp, PDF checks |
| `src/server/validation.ts` | zod schemas for every form input |
| `src/server/rate-limit.ts` | DB-backed rate limits |
| `src/server/audit.ts` | Append-only audit log writer |
| `src/components/*` | UI: `ui/` primitives, `layout/`, `dashboard/`, feature folders |
| `messages/{fr,ar,en}.json` | All UI text (identical keys, enforced by a unit test) |
| `drizzle/*` | SQL migrations (generated + custom security SQL) |
| `scripts/*` | Local DB, bootstrap, migrate, seeds, admin grant, reset, i18n key extractor, standalone launcher |

## Request flow of a mutation

1. A form posts to a Server Action (Next.js checks the Origin header).
2. `runAction()` wraps the body; the action resolves the identity **server-side**
   (`requireViewerForAction`, `requireBusinessForAction(capability)`, `requireAdminForAction`).
   Client-sent ids are only *references*: ownership is always re-checked in the query
   (`WHERE business_id = <membership business>`).
3. Input is parsed with zod (`parseForm`); prices, statuses and roles are never taken from the client.
4. A rate limit is enforced where abuse is possible.
5. The service runs inside a transaction. Status changes use `src/domain/state-machines.ts` and a
   guarded `UPDATE ... WHERE status = <expected>`; zero affected rows means a concurrent change
   (`conflict`). Stock is allocated only by `createReservationTx()`; the DB trigger is the final
   authority on capacity.
6. Notifications are written in the same transaction; emails go to an outbox processed after commit
   and by the cron job (retries).
7. An audit entry is written for security-relevant actions.
8. The action returns an `ActionState` (`ok`, message key, field errors) or redirects.

## Key mechanisms

- **Tenant isolation:** every business query filters by the business id from the server-side
  membership. Cross-business item insertion is also rejected by triggers.
- **RLS:** conversations, participants, messages, notifications and verification documents are only
  reachable through `withRls(viewer, fn)` which sets `app.user_id` / `app.context` for the
  transaction; policies use `jri_current_user_id()`, `jri_is_admin()`, `jri_is_business_member()`.
- **Availability:** `jri_product_peak_allocation(product, start, end)` computes the peak concurrent
  allocation (reservations + blocks); the capacity trigger locks the product row and raises
  `JRI_INSUFFICIENT_STOCK` when exceeded. Search uses the same function.
- **Time:** stored in UTC (`timestamptz`), displayed and entered in Africa/Casablanca
  (`src/domain/time.ts`, next-intl `timeZone`).
- **Money:** integer centimes (MAD) everywhere; conversion only at display.
- **i18n:** next-intl with `[locale]` segment (`fr` default, `ar` RTL, `en`). `scripts/i18n-keys.ts`
  statically extracts used keys; `tests/unit/i18n.test.ts` verifies parity, ICU syntax, placeholders,
  error codes and server validation codes.
- **Media:** images are re-encoded to WebP variants (metadata stripped) at upload; private PDFs are
  stored separately and downloaded only by admins through short-lived HMAC-signed URLs.
- **SEO:** canonical + hreflang on every public page, JSON-LD (Product, Organization, Breadcrumb),
  dynamic sitemap, `noindex` on private areas, robots gated by `JRI_ALLOW_INDEXING`.
- **Observability:** structured JSON logs (`src/server/logger.ts`), `onRequestError` instrumentation
  (path without query string, truncated message, digest), `/api/health`.
