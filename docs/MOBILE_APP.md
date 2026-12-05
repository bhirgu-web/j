# Mobile Application

## Product decision

Karma Phal Jyotish will have a dedicated React Native application, built with Expo, in `apps/mobile`. The Android application is the first release target for Google Play. The same codebase is kept iOS-ready, but the current delivery target is Android.

The app and website must use the same NestJS API, PostgreSQL data model, customer identity, booking records, payment transactions and service availability. The app must never maintain a separate customer/booking database. The three website themes remain a website presentation feature; the mobile app has its own mobile-first interface and brand system.\n\n### Approved role model\n\n- One mobile application with role-aware workspaces, not separate Customer and Pandit apps.\n- **Customer:** customer account, profile, service discovery, bookings, payments, receipts and support.\n- **Pandit:** a protected workspace for an Admin-verified and active Pandit, covering profile, service area, availability, assigned bookings and completion updates.\n- **Admin:** full Admin Dashboard remains web-only for the initial release. Mobile Admin access is deferred until a separate security and operational review approves its scope.\n- A local workspace choice is navigation only; it never grants authority. The backend must derive roles from the authenticated session and enforce permissions on every protected endpoint. A Pandit must not access another Pandit’s records.\n- Customer and Pandit identity use the shared platform identity and database. Pandit verification status and role assignment are controlled by Admin.\n- Until real authentication and Pandit APIs are implemented, any workspace preview must be clearly labelled as non-functional and must not imply that login, booking management or payouts are available.

## Workspace commands

- `pnpm dev:mobile` — start Expo development server.
- `pnpm --filter @karma-phal/mobile android` — launch on an Android emulator/device when local Android tooling is configured.
- `pnpm --filter @karma-phal/mobile typecheck` — type-check the mobile app.

## Initial app shell

The first scaffold includes Hindi-first home, service catalogue, booking and account tabs, Phase 1 service cards, planned-feature labels and a basic API liveness check. It is a UI foundation only: customer authentication, real booking/payment, push notifications and domain-specific screens must be implemented against their real API endpoints before release. The UI must not present planned modules as already available.

## Planned feature parity

- Identity: sign up/login, secure session, profile, language, address and birth details.
- Jyotish: consultation discovery, expert profiles, appointment booking and consultation history.
- Kundli: birth data entry, saved charts, report viewing/download and sharing controls.
- Panchang: location-aware daily panchang, festivals and reminders.
- Puja/path/havan: catalogue, regional availability, booking, status and receipts.
- Sanskar and vivah: ceremony information, muhurat and verified partner booking.
- Pitru karma and tirth: service details, location/availability and booking.
- Mandir, prasad and donation: verified temple/organization details, payment and receipts.
- Dharmik store: product catalogue, cart, orders, tracking and invoices.
- Academy/library: course content, lessons, progress, licensed books and audio.
- Family calendar: reminders, saved dates and notification preferences.
- Support: booking help, cancellation/refund status, contact and grievance flow.

Each feature will be enabled only when its backend, security, payment, content and support workflows are ready. The Admin feature-control settings should govern availability consistently on the website and app.

## Android release checklist

1. Finalize app icon, adaptive icon, splash screen, store screenshots and privacy policy.
2. Configure a production API URL and secure authentication/token storage; never ship localhost API URLs.
3. Implement and test customer authentication, payment provider handoff, deep links, notification consent and account deletion.
4. Test accessibility, small screens, slow networks, offline/error states, crash reporting and Android device compatibility.
5. Build a signed Android App Bundle (AAB), upload to Play Console internal testing, resolve review feedback and then submit for production.
6. Keep target SDK aligned with the Play Console policy at submission time.

No Play Console account, signing key, Android release build or store listing has been created. Do not publish until the production backend, privacy disclosures and complete feature flows have been reviewed.
