# Design system

Tailwind CSS 4 with tokens declared in `src/app/globals.css` (`@theme`). Components live in
`src/components/ui`.

## Tokens

| Token family | Use |
| --- | --- |
| `ink-*` (deep green) | Brand, primary actions, active navigation |
| `clay-*` (terracotta) | Accent, badges, counters |
| `sand-*` (warm neutrals) | Backgrounds, borders, surfaces |
| `leaf-*` · `info-*` · `warning-*` · `danger-*` | Status colours (success, info, warning, error) |
| `text`, `text-muted`, `text-subtle` | Text hierarchy |
| `--font-latin` (Instrument Sans), `--font-arabic` (IBM Plex Sans Arabic) | Typography, self-hosted at build by `next/font` |

Text/background pairs are chosen for WCAG AA contrast (4.5:1 for body text).

## Components (`src/components/ui`)

`Button` / `ButtonLink` (variants primary, accent, secondary, ghost, danger, link; sizes sm/md/lg) ·
`fields` (TextField, TextAreaField, SelectField, CheckboxField with label, hint, error and
`aria-describedby`) · `ActionForm` + `SubmitButton` (Server Action forms with pending state, field
errors and live status) · `Card`, `CardHeader`, `CardBody`, `PageHeader` · `Notice` (info, success,
warning, danger) · `EmptyState` · `StatusBadge` · `Money` (centimes → MAD) · `DateRange`/`DateTime`
(Africa/Casablanca) · `Rating` · `Pagination`. Layout: `SiteHeader`, `MobileNav` (Radix dialog),
`AccountMenu`, `LanguageSwitcher`, `SiteFooter`, dashboard `DashboardShell` + `SideNav`.

## Rules

- **All text from `messages/*.json`**, never hard-coded.
- **RTL:** use logical properties only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`);
  directional icons get `rtl-flip`; Latin-only values (codes, emails, phone, keys) get `dir="ltr"`.
- **Accessibility (WCAG 2.2 AA target):** semantic landmarks, one `h1` per page, skip link, visible
  focus rings, labels on every control, `aria-current` in navigation, status messages announced,
  touch targets of 40–44 px (WCAG 2.2 requires 24 px minimum), `prefers-reduced-motion` respected, images with alt text.
- **Mobile first:** layouts are tested at 393 px (Pixel 7) and 1280 px with no horizontal overflow
  (E2E check); dashboards use horizontally scrollable tabs on mobile.
- Server→client boundary: pass rendered elements (`ReactNode`), never component references
  (e.g. icons), to client components.
- No fake content: no invented reviews, counters or testimonials; empty states explain what to do.
