# Initial System Architecture

## Principles

- Keep Karma Phal Jyotish fully independent from Silku: source code, credentials, database, storage, deployments and payment configuration.
- Start with a modular API architecture; avoid premature microservices.
- Treat birth details, identity documents, contact data and payment references as sensitive personal data.
- Enforce authorization on the server for every privileged operation.
- Make financial events auditable and idempotent.

## Separate applications and host boundaries

| Application | Repository path | Production host | Access |
|---|---|---|---|
| Customer website | `apps/web` | root / `www` | Customer only |
| Customer mobile | `apps/mobile` | Android / iOS stores | Customer only |
| Pandit web | `apps/pandit-web` | `pandit.<domain>` | Pandit role only |
| Pandit mobile | `apps/pandit-mobile` | Separate Android / iOS app | Pandit role only |
| Admin web | `apps/admin-web` | `admin.<domain>` | Admin/staff roles |
| Super Admin web | `apps/superadmin-web` | `superadmin.<domain>` | Super Admin role only |
| Shared API | `apps/api` | Independent API host | Role and permission checked per endpoint |

Customer and Pandit mobile apps are separate Expo applications with distinct application identifiers and release lifecycles. Admin and Super Admin are web-only in the approved scope. The customer website has no privileged portal UI or Admin API proxy routes.

### Authentication boundaries

- Login endpoints issue distinct signed session audiences: `admin`, `super_admin`, and `pandit`.
- Each web portal uses a different HttpOnly, SameSite=Strict cookie; browser JavaScript cannot read the session token.
- API guards verify both the authenticated role and the signed session audience. A Pandit session cannot be used for Admin APIs; an Admin session cannot be used for Super Admin APIs.
- Super Admin sessions can use permitted Admin management endpoints as the elevated role; Admin users cannot access Super Admin account-management endpoints.
- First-login password rotation is enforced before normal portal actions. MFA, login rate limiting, recovery controls and device/session management remain required before production.
- A subdomain is not itself a security boundary. Backend authorization is mandatory for every protected request.

## Shared backend and data

1. API: NestJS authentication, profiles, partner verification, locations, service catalogue, availability, bookings, payments, ledger, refunds, notifications and reporting.
2. Database: one platform PostgreSQL database for customers, pandits, verification records, service areas, services, bookings, payment events, invoices, ledger entries, refunds, settlements, roles and audit events.
3. Storage: private identity/verification documents and controlled public approved media.
4. Integrations: independent Karma Phal Jyotish payment provider, email/SMS/WhatsApp and future calendar/analytics.
5. Jyotish calculation domain: isolated module with documented ephemeris/source, timezone handling, ayanamsha and reproducible tests.

Separate apps share API and business records, not UI state or client-side authorization. Never trust a role selected in a client. Never place secrets in mobile bundles.

## Suggested stack (not yet provisioned)

- Web: Next.js and TypeScript.
- Mobile: Expo / React Native, separate Customer and Pandit applications.
- Backend: Node.js with NestJS.
- Database: PostgreSQL (managed provider to be selected).
- Hosting: managed provider to be selected independently of Silku.
- Tests: unit, API integration, authorization, payment-webhook and browser end-to-end tests.

These are proposed choices, not evidence that any provider or project has been created.

## Finance

For a ₹1,000 service with ₹800 payable to the pandit and ₹200 platform commission, ₹200 is gross platform commission revenue, not net profit. Gateway charges, applicable taxes, refunds and operating expenses are separate. Settlement flows depend on provider approval and contracts.

## Security baseline

- Store secrets only in provider secret managers; never commit credentials.
- Hash passwords with a modern password-hashing algorithm; never log credentials or OTPs.
- Use short-lived sessions, rate limits and MFA for privileged accounts.
- Restrict identity documents to authorized reviewers and private storage.
- Minimize collected birth data and define retention, export and deletion workflows.
- Verify payment webhooks cryptographically and use idempotency keys.
- Log security-relevant actions without logging secrets or unnecessary personal data.
- Back up databases, encrypt transport/storage where supported and test restoration.

## Deployment

Use separate development, staging and production environments with distinct credentials and databases. Use independent Karma Phal Jyotish hosting, storage, payment configuration and secrets; never reuse Silku resources. Production requires reviewed migrations, backups, health checks, rollback instructions and smoke tests.

## Separate application deployment and access boundaries

Deploy the five web/mobile surfaces independently: the customer website (`apps/web`), Customer mobile app (`apps/mobile`), Pandit web portal (`apps/pandit-web`) and Pandit mobile app (`apps/pandit-mobile`), Staff Admin portal (`apps/admin-web`) and Super Admin portal (`apps/superadmin-web`). The intended owned-domain mapping is root/`www` for customers, `pandit` for Pandit, `admin` for Admin and `superadmin` for Super Admin. Bind each hostname to its own app deployment in the hosting provider; do not route privileged subdomains through the customer app.

The portals share the dedicated NestJS API and business database, but use separate login audiences, API guards and HttpOnly cookies. The backend checks the signed session audience and current database role; subdomain separation alone is not an authorization boundary. Admin, Super Admin and Pandit logins are separate. Admin and Super Admin are web-only in the current approved scope.

Before LIVE, add automated cross-audience authorization tests for every protected controller, CSRF protection for cookie-authenticated mutations, rate limiting, MFA/recovery, security headers and trusted-host/HTTPS checks. The Pandit portal is currently a foundation: Pandit provisioning, identity-document review, profile/service-area management, booking operations and payouts remain to be implemented. No portal is deployed or LIVE.
