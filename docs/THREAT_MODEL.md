# Threat model (V1)

Method: assets → actors → threats (STRIDE-style) → controls → residual risk. Controls are detailed
in [SECURITY.md](SECURITY.md).

## Assets

1. Customer personal data (name, email, phone, messages, requests).
2. Business data (verification documents, private stock, prices, revenue indicators).
3. Integrity of stock and reservations (no overbooking).
4. Accounts and sessions, especially administrators.
5. Platform reputation: moderation, no fake reviews, no spam.
6. Secrets (auth secret, signing keys, SMTP, database passwords).

## Actors

Anonymous visitor · registered customer · business member (owner/manager) of business A trying to
reach business B · malicious insider with a stolen admin password · bots (credential stuffing,
scraping, spam) · someone with access to backups or logs.

## Threats and controls

| # | Threat | Controls | Residual risk |
| --- | --- | --- | --- |
| T1 | **Cross-business data access** (IDOR on products, requests, reservations, calendar) | Business id from server-side membership in every query; triggers reject cross-business items; integration tests for isolation | Low |
| T2 | **Privilege escalation** at sign-up (role=admin) or by a manager | `role`/`banned` not client-settable; admin only via CLI; capabilities by membership role; tests | Low |
| T3 | **Reading private conversations / notifications / documents** | RLS policies + app checks; signed, expiring, admin-bound URLs for documents; audit | Low |
| T4 | **Admin account takeover** | Mandatory TOTP 2FA, rate limits, session revocation on grant, audit log, 404 for non-admins | Low–medium (phishing of TOTP codes remains possible) |
| T5 | **Session theft** | httpOnly/Secure/SameSite cookies, CSP with nonces, no cookie cache (immediate revocation), session list + "sign out other sessions" | Low |
| T6 | **Credential stuffing / brute force** | Per-IP and per-account limits (app + Better Auth), IP from proxy-overwritten `X-Real-IP`, email verification | Medium without a WAF; add Cloudflare if attacks appear |
| T7 | **Overbooking** via concurrent requests | Capacity trigger with row lock and peak-allocation function; guarded status updates; concurrency integration tests | Very low |
| T8 | **Malicious uploads** (polyglots, image bombs, scripts) | Size limits, sharp decode + re-encode, pixel/dimension limits, PDF magic bytes, private storage, random keys, `nosniff` | Low (PDFs not malware-scanned) |
| T9 | **XSS / injection** | React escaping, escaped JSON-LD, strict CSP, parameterised SQL, zod validation | Low |
| T10 | **CSRF** | Server Actions Origin check, SameSite cookies, `form-action 'self'` | Low |
| T11 | **API abuse / spam** (messages, requests, reports, tracking) | Rate limits per user/IP, idempotency keys, moderation queue, reports | Medium (no CAPTCHA in V1) |
| T12 | **Fake reviews** | Review only after a completed reservation, one per reservation, within 90 days; business can respond, admins moderate | Low |
| T13 | **Secret leakage** | Env vars only, `.env*` ignored, startup validation, no secrets in logs, standalone build excludes runtime data | Low |
| T14 | **Spoofed client IP** | Only proxy-set `X-Real-IP` trusted | Low if the proxy is configured as documented |
| T15 | **Data loss** | Daily encrypted off-site backups, restore procedure (DEPLOYMENT.md) | Medium until a restore test is performed |
| T16 | **Unauthorised indexing of private pages / staging** | `noindex` on private areas, robots gated by `JRI_ALLOW_INDEXING` + production | Low |
| T17 | **Cron endpoint abuse** | Bearer secret, constant-time comparison, POST only | Low |
| T18 | **Personal data over-retention** | Retention jobs, account deletion with anonymisation | Low (audit-log retention period to set with the lawyer) |

## Out of scope for V1 / follow-ups

Payments (none in V1), WAF/DDoS protection, CAPTCHA, malware scanning, external penetration test,
security monitoring/alerting beyond logs and health checks.
