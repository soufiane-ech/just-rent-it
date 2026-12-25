# Security

This document lists the controls in place. The threat analysis is in [THREAT_MODEL.md](THREAT_MODEL.md).
Report a vulnerability privately to the founders (security contact to define before launch); do not
open a public issue.

## Authentication and sessions

- Better Auth, email + password (min. 10 characters, hashed with scrypt by Better Auth), mandatory
  email verification before sign-in, password reset by single-use link (1 h), optional Google OAuth
  (disabled when `GOOGLE_CLIENT_ID` is empty).
- Sessions: opaque token in an `httpOnly`, `SameSite=Lax`, `Secure` (production) cookie prefixed
  `jri`; 30-day expiry, refreshed daily; **no cookie cache**, so every request re-validates the
  session in the database (a ban or deletion takes effect immediately).
- Password change and 2FA (de)activation revoke other sessions and rotate the current one; the user
  is then redirected so the new cookie is used.
- TOTP two-factor authentication with backup codes, optional for users, **mandatory for
  administrators** (the admin area redirects to the security page until it is on).
- Sign-up cannot choose a role: `role`, `banned`, `deletedAt` are `input: false`; `accountType` is
  normalised to `customer`/`professional`. Administrators exist only through
  `npm run admin:grant -- <email>` (server shell access required, audited, sessions revoked).
- Banned or deleted users are refused at session creation and at every request.
- Sign-up with an existing email sends an "existing account" email instead of revealing the account.

## Authorization

- Identity is always resolved on the server: `getViewer()`, `requireViewer()`,
  `requireBusinessForAction(capability)`, `requireAdminForAction()` (`src/server/auth/session.ts`).
- Business capabilities depend on the membership role (owner/manager) and on the business status
  (only **approved** businesses can publish; `src/domain/permissions.ts`).
- Tenant isolation: every business query filters by the business id taken from the server-side
  membership; client ids are references only. DB triggers reject cross-business items/blocks.
- Private data (conversations, messages, notifications, verification documents) is protected by
  PostgreSQL **row-level security** in addition to application checks.
- The admin area returns 404 to non-admins (not advertised).
- Status changes follow the state machines (`src/domain/state-machines.ts`) with guarded updates.
- Prices, totals, statuses and roles are computed on the server, never read from the client.

## Input, output and files

- Every input is parsed with zod (`src/server/validation.ts`): lengths, enums, UUIDs, dates, money.
- SQL only through Drizzle parameterised queries (no string-built SQL with user input).
- React escapes output; the only raw HTML is JSON-LD, serialised with `<` escaped.
- Content-Security-Policy with a per-request nonce (`script-src 'self' 'nonce-…' 'strict-dynamic'`,
  `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`), plus `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, strict `Referrer-Policy`, `Permissions-Policy`, HSTS (production),
  `Cross-Origin-Opener-Policy`.
- Uploads: size limits (10 MB), images decoded and **re-encoded** by sharp (pixel limit, max
  8000 px, EXIF/metadata removed, WebP variants with random keys); verification documents accept
  PDF (checked by magic bytes) or images (re-encoded to JPEG), stored in the **private** area and
  served only to admins through short-lived HMAC-signed URLs, with audit.
- Server Actions body limit 12 MB; Next.js checks the Origin of Server Action requests (CSRF).

## Abuse protection

- DB-backed rate limits (`src/server/rate-limit.ts`) on sign-in (per IP and per account), sign-up,
  password reset, verification emails, 2FA, password change, messages, conversations, requests,
  reports, reviews, uploads, tracking and generic mutations; plus Better Auth's own limits.
- Client IP = `X-Real-IP`, which the reverse proxy **must overwrite** with the TCP peer address
  (DEPLOYMENT.md). The client-controlled first `X-Forwarded-For` entry is never trusted.
- Idempotency keys on rental requests (double submission), unique constraints on reviews.
- Reports (listing, business, review, message, user) feed the moderation queue.

## Secrets and configuration

- Secrets only in environment variables (`.env.local` locally, a root-only file in production);
  `.env*` files are git-ignored (`.env.example` contains placeholders only).
- Startup validation (`src/server/env.ts`) refuses missing secrets, an http `APP_URL` and a missing
  SMTP server in production. The local-testing escape hatches `JRI_ALLOW_HTTP` /
  `JRI_ALLOW_DEV_MAIL` are refused unless `APP_URL` is a local http address;
  `JRI_DISABLE_APP_RATE_LIMIT` is ignored in production.
- The standalone build excludes `storage/`, `.env*`, docs, tests and scripts from file tracing.
- Logs are structured JSON; they never contain passwords, tokens, message bodies or query strings.
- The database runtime role has no DDL rights and is subject to RLS; migrations use another role.

## Privacy (Law 09-08) and retention

- Minimal personal data; a customer's phone is shown to a business only once a reservation is confirmed.
- Analytics use a salted daily hash of the visitor, no third-party trackers, no advertising cookies.
- Users can delete their account (`/account/delete`): personal data is anonymised, records needed by
  the other party (reservations) keep a neutral placeholder.
- Retention periods: see DATABASE.md § Retention.
- **Before launch:** CNDP declaration (and authorisation if data is hosted outside Morocco), lawyer
  review of the legal drafts, security contact and data-protection contact published.

## Security review (V1) — results

Reviewed: authorization paths of every Server Action and API route, tenant isolation, RLS, sign-up
role handling, admin access and 2FA, uploads, signed URLs, cron authentication, rate-limit IP source,
session handling, secrets handling, build output, dependencies.

Fixed during the review:
1. Better Auth trusted the first `X-Forwarded-For` entry for its per-IP limits (spoofable) → only `X-Real-IP`.
2. The standalone build traced `storage/` into the bundle (dev-mail files with sign-in tokens) → excluded.
3. Local-testing switches could be enabled on a real server → refused for non-local `APP_URL` / production.
4. After 2FA activation or password change the rotated session made the next render fall back to a
   stale cookie → explicit redirect.

Remaining / accepted:
- `npm audit`: 4 moderate advisories in `drizzle-kit`'s dev-only esbuild (development tool, not in the
  production bundle).
- No malware scanning of uploaded PDFs (they are only opened by admins; consider ClamAV later).
- No WAF / DDoS protection beyond rate limits (put Cloudflare free plan in front if needed).
- A professional penetration test is recommended before or shortly after launch.
