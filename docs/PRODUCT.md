# Product (V1)

Source of truth for intent: [MASTER_PROMPT.md](MASTER_PROMPT.md). This page summarises what V1
actually implements.

## Roles

| Role | How | Can |
| --- | --- | --- |
| Guest | — | Browse, search, view products and businesses, read guides and legal pages |
| Customer | Sign-up (email verified) or Google | Booking and quote requests, reservations, messages, favorites, reviews, reports, notifications, account security and deletion |
| Professional (business owner/manager) | Sign-up as professional → onboarding → admin approval | Business profile and documents, products (after approval), stock and blocks, calendar, requests, quotes, reservations, messages, review responses, analytics |
| Administrator | `npm run admin:grant` + mandatory 2FA | Moderation (businesses, products, reviews, reports), users (ban/unban), reservations lookup and cancellation, categories/attributes, cities, plans, audit log |

## Main journeys

1. **Find equipment:** home or header search → filters (category with its attributes, city, price
   range and unit, dates + quantity with live availability, verified businesses, rating, condition)
   → product page (photos, prices per hour/day/week or "on quote", business card, reviews, related).
2. **Request:** signed-in customer chooses *booking* (dates, quantity, pickup/delivery, message,
   live availability and indicative estimate) or *quote*. Reference `R-XXXXXXXX`. The business has
   7 days (or until the start date) to answer, then the request expires.
3. **Business answers:** confirm (reservation created atomically, stock allocated), send a quote
   (with items, alternative dates/quantity, validity), ask for information, or reject.
   The customer accepts or declines a quote (`Q-XXXXXXXX`).
4. **Reservation life cycle:** confirmed → in progress (handover) → completed (return), or cancelled
   by either party / admin. Reminders before the start.
5. **Review:** after completion, within 90 days, one per reservation; the business may respond;
   admins can hide abusive reviews.
6. **Business onboarding:** profile (name, city, categories, contact person, professional email and
   phone, optional registration number, description ≥ 40 characters, rental conditions) + verification documents → submit → admin approves/rejects with a
   note → approved businesses submit products (at least one image) for admin review;
   once approved, a product can be unpublished and republished without a new review.
7. **Messaging:** customer ↔ business conversations linked to a product/request; unread counters;
   email notification.

## Statuses

- Business: draft → submitted → under_review → approved / rejected; approved ↔ suspended.
- Product: draft → pending_review → published / rejected; published ↔ unpublished; archived.
- Request: pending, info_requested, quoted → confirmed / rejected / cancelled / expired.
- Quote: sent → accepted / declined / withdrawn / expired.
- Reservation: confirmed → in_progress → completed; cancelled.
- Report: open → in_review → resolved / dismissed.

## Business rules

- Only **approved** professional businesses can publish; guests can browse without an account.
- Prices in MAD (integer centimes), per hour, day or week, or quote-only; estimates are indicative
  (deposit and fees excluded). No online payment in V1.
- Times entered and displayed in Africa/Casablanca; a rental lasts at most 366 days, starts at most
  2 years ahead, not in the past (15 min tolerance), and respects the product minimum duration.
- Stock: `total_quantity - unavailable_quantity`, never exceeded at any instant (DB-enforced).
- No fabricated reviews, counters or testimonials anywhere.
- Subscriptions: every business gets the free "launch" plan; commercial plans stay inactive
  (`FEATURE_MONETIZATION=false`) until pricing and billing are decided.
- Languages: French (default), Arabic (RTL), English; emails in the user's preferred language.

## Out of scope for V1

Online payment and deposits, contracts/e-signature, delivery logistics and tracking, native mobile
apps, multi-branch businesses and staff roles beyond owner/manager, SMS/WhatsApp notifications,
advanced analytics exports.
