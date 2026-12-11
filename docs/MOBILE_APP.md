# Separate Mobile Applications

## Approved product architecture

Karma Phal Jyotish has two distinct mobile applications, not a role-switching app:

1. Customer App in `apps/mobile` (`@karma-phal/mobile`): customer registration, services, bookings, payments, receipts, support and profile.
2. Pandit App in `apps/pandit-mobile` (`@karma-phal/pandit-mobile`): Pandit onboarding, verification status, profile, service areas, availability, assigned bookings and finance statements when APIs are ready.

Each app has a separate frontend, navigation, release lifecycle, Android application ID and iOS bundle identifier. No Customer/Pandit role selector and no Admin/Super Admin access in either app.

## Separate web portals

- Main/root or www domain: Customer-only website (`apps/web`).
- `pandit` subdomain: Pandit web portal (`apps/pandit-web`).
- `admin` subdomain: staff Admin portal (`apps/admin-web`).
- `superadmin` subdomain: separate Super Admin portal (`apps/superadmin-web`).

Admin and Super Admin are web-only in the approved scope. The Customer website has no privileged UI or Admin API proxy. Each portal has its own HttpOnly session cookie and API audience. The API validates role and audience on every protected request.

## Shared platform services

All surfaces use the same Karma Phal Jyotish API and PostgreSQL business records. They do not share UI or client-side authorization. Pandit access is limited to the authenticated Pandit's own permitted records. Privileged portals require MFA, short sessions, audit trails and re-authentication for sensitive actions.

## Workspace commands

- `pnpm dev:mobile` — Customer Expo app.
- `pnpm dev:pandit-mobile` — Pandit Expo app.
- `pnpm dev:pandit-web` — Pandit web portal.
- `pnpm dev:admin` — Admin web portal.
- `pnpm dev:superadmin` — Super Admin web portal.
- `pnpm --filter @karma-phal/mobile typecheck`.
- `pnpm --filter @karma-phal/pandit-mobile typecheck`.

## Delivery status

Customer app foundation includes Hindi-first home, service catalogue, booking and account tabs. Pandit app and web portal foundations include onboarding/verification, availability and assigned-booking sections clearly marked as staged. Portal login endpoints are audience-scoped, but actual Pandit account provisioning, profile verification, real booking/payment and payout workflows must be implemented and tested against APIs before release.

No Play Console account, signing key, release build, store listing, production domain or portal deployment has been created. No app or portal is LIVE.

## Related web portal separation

The main website is customer-facing only. Pandit web workspace is served on the Pandit subdomain, while Admin and Super Admin have distinct subdomains and role-restricted sessions. Admin and Super Admin are web-only in the current approved scope. See `docs/ARCHITECTURE.md` for host routing and authorization boundaries.
