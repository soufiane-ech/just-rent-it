# Roadmap

## V1 — built (this repository)
Marketplace, customer area, business area, administration, FR/AR/EN, security controls, tests,
deployment documentation. Status details: [PROGRESS.md](PROGRESS.md).

## Before public launch (founders)
1. Lawyer review of legal drafts; CNDP declaration (and transfer authorisation if hosted abroad).
2. Choose hosting (EU vs Morocco), domain, SMTP provider; configure SPF/DKIM/DMARC.
3. Deploy following DEPLOYMENT.md, create the first admin, enable 2FA, test a backup restore.
4. Test SMTP, Google sign-in (if wanted) and S3 storage (if used) in staging.
5. Replace demo data with real reference content; onboard pilot businesses (real data only).
6. Accessibility audit with a screen reader (NVDA/VoiceOver) and an external penetration test.
7. Set `JRI_ALLOW_INDEXING=true` only when the public site is ready.

## V1.1 (after pilot feedback)
- E2E coverage for business onboarding → approval → publication, image upload, quotes.
- CAPTCHA (e.g. Cloudflare Turnstile) on sign-up/messages if spam appears.
- Malware scanning of uploaded PDFs; uptime and error alerting.
- SMS/WhatsApp notifications (paid provider, opt-in).

## V2 (to validate with the market)
- Subscriptions billing and featured listings (`FEATURE_MONETIZATION`), with a Moroccan payment provider (CMI or other).
- Deposits / online payments, contracts and e-signature.
- Multi-branch businesses, staff roles, delivery management.
- Public API and mobile apps.
