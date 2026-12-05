# Initial System Architecture

## Principles

- Keep Karma Phal Jyotish fully independent from Silku: source code, credentials, database, storage, deployments and payment configuration.
- Start with a modular API architecture; avoid premature microservices.
- Treat birth details, identity documents, contact data and payment references as sensitive personal data.
- Enforce authorization on the server for every privileged operation.
- Make financial events auditable and idempotent.

## Separate application surfaces

| Surface | Purpose | Access |
|---|---|---|
| Root / www website | Customer discovery, content, registration, booking and support | Customer only |
| Customer mobile app | Services, bookings, payments, profile and support | Customer only |
| pandit subdomain | Pandit web portal | Verified Pandit |
| Pandit mobile app | Pandit operations | Verified Pandit |
| admin subdomain | Staff operations, CMS, reviews, bookings and finance | Admin/staff RBAC |
| superadmin subdomain | Governance, privileged accounts, role policy and security | Super Admin only |

Customer and Pandit are separate Expo applications with unique package/bundle identifiers and release lifecycles. Admin and Super Admin are separate web portals only in the approved scope. The customer website must not expose Pandit/Admin/Super Admin login links or privileged routes.

Subdomains are not an authorization control. The API validates identity, role and permission on every request. Privileged portals require MFA, short sessions, audit trails and re-authentication for sensitive actions. Pandit access is scoped to the authenticated Pandit's own records.

## Shared backend and data

1. API: NestJS authentication, profiles, partner verification, locations, service catalogue, availability, bookings, payments, ledger, refunds, notifications and reporting.
2. Database: one platform PostgreSQL database for customers, pandits, verification records, service areas, services, bookings, payment events, invoices, ledger entries, refunds, settlements, roles and audit events.
3. Storage: private identity/verification documents and controlled public approved media.
4. Integrations: independent Karma Phal Jyotish payment provider, email/SMS/WhatsApp and future calendar/analytics.
5. Jyotish calculation domain: isolated module with documented ephemeris/source, timezone handling, ayanamsha and reproducible tests.

Separate apps share API and business records, not UI state or authorization. Never trust a role selected in a client. Never place secrets in mobile bundles.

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