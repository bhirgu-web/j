# Separate Mobile Applications

## Approved product architecture

Karma Phal Jyotish has two distinct mobile applications, not a role-switching app:
1. Customer App in apps/mobile (package @karma-phal/mobile): customer registration, services, bookings, payments, receipts, support and profile.
2. Pandit App in apps/pandit-mobile (package @karma-phal/pandit-mobile): Pandit onboarding, verification status, profile, service areas, availability, assigned bookings and finance statements when APIs are ready.

Each app has a separate frontend, navigation, release lifecycle, Android application ID and iOS bundle identifier. No Customer/Pandit role selector and no Admin/Super Admin access in either app.

## Web surfaces

- Main/root or www domain: customer-facing website only.
- pandit subdomain: Pandit web portal.
- admin subdomain: Administrator/staff portal with least-privilege permissions.
- superadmin subdomain: separate Super Admin governance portal.

Admin and Super Admin are web-only in the approved scope. The customer host must not expose privileged routes or login links. Host separation is not an authorization boundary: the API validates identity, role and permission on every request.

## Shared platform services

All surfaces use the same Karma Phal Jyotish API and PostgreSQL business records. They do not share UI or client-side authorization. The backend derives roles from authenticated sessions. Pandit access is limited to the authenticated Pandit's own permitted records. Privileged portals require MFA, short sessions, audit trails and re-authentication for sensitive actions.

## Workspace commands

- pnpm dev:mobile — Customer Expo app.
- pnpm dev:pandit-mobile — Pandit Expo app.
- pnpm --filter @karma-phal/mobile typecheck
- pnpm --filter @karma-phal/pandit-mobile typecheck

## Delivery status

Customer app foundation includes Hindi-first home, service catalogue, booking and account tabs. Pandit app foundation includes onboarding/verification, availability and assigned-booking sections clearly marked as staged. Both are UI foundations only; authentication, real booking/payment and other workflows must be implemented and tested against APIs before release.

No Play Console account, signing key, release build, store listing, production domain or portal deployment has been created. No app or portal is LIVE.