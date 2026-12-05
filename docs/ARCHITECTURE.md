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

## Host isolation implementation notes

The Next.js web app uses a host-aware proxy. Configure `APP_DOMAIN` (for example, `your-domain.example`) or explicit `ADMIN_HOST`, `SUPERADMIN_HOST` and `PANDIT_HOST` values in the web hosting environment. The proxy rewrites each subdomain to its own internal route tree and returns 404 for privileged portal paths on the customer host. Unknown/unconfigured privileged subdomains do not get portal access. Localhost path access is intentionally allowed only in non-production development.

Admin and Super Admin use distinct HttpOnly, SameSite=Strict cookies with separate API proxy paths. Each proxy validates the session role against the backend before forwarding protected requests; Admin sessions explicitly reject Super Admin accounts, and the Super Admin proxy accepts only the super_admin role. The upstream API still enforces its own guards. Pandit portal UI is currently a non-authenticated foundation only: Pandit identity, verification and booking APIs must be implemented before granting partner access.

This is defense in depth, not a substitute for production review. Configure trusted reverse-proxy host handling, HTTPS, CSRF protections for cookie-authenticated mutations, rate limits, MFA, audit review and end-to-end authorization tests before LIVE deployment.
