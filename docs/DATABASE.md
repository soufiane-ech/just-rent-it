# Database

PostgreSQL 17, UTF-8 with the `C` collation (identical behaviour on every OS; Arabic text is stored
as-is and searched through a normalised `search_text` column). Extensions: `pg_trgm`, `btree_gist`,
`citext`.

## Roles

| Role | Login | Purpose |
| --- | --- | --- |
| `jri_owner` | yes | Owns the schema, runs migrations (`DATABASE_MIGRATION_URL`). Never used by the app at runtime. |
| `jri_app_role` | no | Group that receives DML grants (SELECT/INSERT/UPDATE/DELETE) from the migrations. No DDL. |
| `jri_app` | yes | Runtime login (`DATABASE_URL`), member of `jri_app_role`, subject to row-level security. |

Create them on a real server with `npm run db:bootstrap` (see DEPLOYMENT.md). Locally,
`npm run db:local` creates them with dev-only passwords.

## Tables (by area)

| Area | Tables |
| --- | --- |
| Auth (Better Auth) | `users`, `sessions`, `accounts`, `verifications`, `two_factors`, `auth_rate_limits`, `user_preferences` |
| Reference | `cities`, `categories` (2 levels), `category_attributes` |
| Businesses | `businesses`, `business_members` (owner/manager), `business_categories`, `business_status_events` (append-only), `verification_documents` (RLS) |
| Catalog & stock | `products`, `product_prices` (hour/day/week, centimes), `product_images`, `availability_blocks`, `favorites` |
| Rentals | `rental_requests`, `quotes`, `quote_items`, `reservations`, `reservation_items`, `reviews` |
| Messaging | `conversations`, `conversation_participants`, `messages` (all RLS) |
| Platform | `notifications` (RLS, with email outbox columns), `reports`, `subscription_plans`, `business_subscriptions`, `analytics_events`, `rate_limits`, `audit_logs` (append-only) |

Conventions: UUID primary keys, `timestamptz` in UTC, money as integer centimes (`*_cents`),
statuses as PostgreSQL enums (`src/server/db/schema/enums.ts`), public references `R-XXXXXXXX`
(requests/reservations) and `Q-XXXXXXXX` (quotes).

## Rules enforced by the database

| Object | Rule |
| --- | --- |
| `jri_product_peak_allocation(product, start, end)` | Peak concurrent quantity allocated (active reservations + blocks) on an interval |
| Triggers `reservation_items_enforce_capacity`, `availability_blocks_enforce_capacity` → `jri_enforce_product_capacity()` | Lock the product row, reject any allocation above `total_quantity - unavailable_quantity` with `JRI_INSUFFICIENT_STOCK` (no overbooking even under concurrency) |
| `products_guard_capacity_change` | Refuses lowering capacity below already committed future allocations |
| `reservation_items_check_business`, `availability_blocks_check_business` | An item/block must belong to the same business as its product |
| `audit_logs_append_only`, `audit_logs_no_truncate`, `business_status_events_append_only` | UPDATE / DELETE / TRUNCATE rejected |
| RLS policies on `conversations`, `conversation_participants`, `messages`, `notifications`, `verification_documents` | Visible only to participants / the recipient / business members / admins, based on `app.user_id` and `app.context` set by `withRls()` |

The application must access RLS tables through `withRls()` / `applyRls()` (`src/server/db`), which
set the context with `set_config(..., true)` (transaction-local).

## Migrations

- `drizzle/0000_init.sql` — generated schema.
- `drizzle/0001_security_inventory_rls.sql` — custom SQL: grants, functions, triggers, RLS policies.
- `drizzle/0002_notification_email_outbox.sql` — email outbox columns.

Workflow: edit `src/server/db/schema/*` → `npm run db:generate -- --name <change>` → review the
SQL → for triggers/RLS write a custom migration in the same folder → `npm run db:migrate` (local) →
`npm run db:migrate -- --test` → tests. In production, migrations run with `jri_owner` during
deployment, **after a backup**. Never edit a production schema by hand and never edit an applied
migration.

## Retention (cron, `src/server/services/maintenance.ts`)

| Data | Kept |
| --- | --- |
| Analytics events | 395 days |
| Rate-limit counters | 24 h |
| Expired sessions / verification tokens | deleted after expiry |
| Notifications | 365 days |
| Conversations without activity | 3 years (messages included) |
| Verification documents (PDF/images) | 90 days after the admin decision (file and row) |
| Audit log | kept (append-only); define a legal retention period with the lawyer |

## Seeds

- `npm run db:seed:reference` — 30 cities, 32 categories, 21 attributes, default free "launch" plan.
  Idempotent (`ON CONFLICT DO NOTHING`), safe in production.
- `npm run db:seed:dev` — fictional demo data through the real services. Refuses `NODE_ENV=production`
  and non-local databases unless `JRI_ALLOW_DEMO_SEED=true` (never set it in production).
- `npm run db:reset:dev -- --yes` — truncates every table of a **local** database only.
