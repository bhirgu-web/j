# Initial System Architecture

## Principles

- Keep Karma Phal Jyotish fully independent from Silku: source code, credentials, database, storage, deployments and payment configuration.
- Start with a modular, maintainable web/API architecture; avoid premature microservices.
- Treat birth details, identity documents, contact data and payment references as sensitive personal data.
- Enforce authorization on the server for every privileged operation.
- Make financial events auditable and idempotent.
- Separate verified facts from user-generated claims and editorial/religious guidance.

## Logical components

1. **Web application:** public pages, customer portal, pandit portal and admin portal; responsive and accessible; Hindi/English foundations.
2. **API:** authentication, profiles, partner verification, locations, service catalogue, availability, bookings, payments, ledger, refunds, notifications and reporting.
3. **Relational database:** customers, pandits, verification records, service areas, services, bookings, payment events, invoices, ledger entries, refunds, settlements, roles and audit events.
4. **File storage:** private storage for identity/verification documents and controlled public storage for approved profile/media assets.
5. **Integrations:** payment provider, email/SMS/WhatsApp provider and future calendar/analytics integrations.
6. **Jyotish calculation domain (Phase 2):** isolated calculation module with documented ephemeris/source, timezone handling, ayanamsha and reproducible test fixtures.

## Suggested stack (not yet provisioned)

- Frontend: Next.js with TypeScript.
- Backend: Node.js with NestJS or a similarly structured TypeScript API.
- Database: PostgreSQL (managed service such as Neon may be evaluated).
- Hosting: managed application hosting (Render may be evaluated).
- Tests: unit, API integration, authorization, payment-webhook and browser end-to-end tests.

These are proposed choices, not evidence that any provider or project has been created.

## Core domain boundaries

- **Identity & access:** customer, pandit, reviewer, support, finance and super-admin roles; least privilege and MFA for privileged accounts.
- **Partner operations:** application, document review, verification status, service capability, service area and availability.
- **Booking:** requested → accepted → scheduled → in progress → completed; cancellation and dispute states must be explicit.
- **Payments:** payment intent/order, provider event, captured/refunded amounts and reconciliation.
- **Finance:** platform revenue/commission, pandit payable liability, refund liability, gateway fees, taxes and operating expenses are distinct ledger concepts.
- **Content & services:** versioned descriptions, pricing, regional applicability and approval status.

## Financial example

For a ₹1,000 service with ₹800 payable to the pandit and ₹200 platform commission, ₹200 is gross platform commission revenue, not net profit. Gateway charges, applicable taxes, refunds and operating expenses must be accounted for separately. Actual marketplace settlement flows depend on provider approval and contractual terms.

## Security and privacy baseline

- Store secrets only in the hosting provider's secret manager/environment configuration.
- Hash passwords using a modern password-hashing algorithm; never log credentials or OTPs.
- Use short-lived, securely stored sessions/tokens and rate limits on authentication and booking endpoints.
- Restrict identity documents to authorized reviewers; use private object storage and expiring access links.
- Minimize collected birth data; define purpose, retention, export and deletion workflows.
- Verify payment webhooks cryptographically; use idempotency keys and reconcile provider records.
- Log security-relevant actions without logging secrets or unnecessary personal data.
- Back up databases, encrypt transport and storage where supported, and test restoration.

## Deployment environments

Use separate development, staging and production environments with distinct credentials and databases. Production deployment requires reviewed migrations, backups, health checks, rollback instructions and smoke tests.
