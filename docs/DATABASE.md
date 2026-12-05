# Database Foundation

## Decision

The first schema is PostgreSQL-compatible and provider-neutral. A dedicated Karma Phal Jyotish database must be provisioned separately from Silku before any migration is applied. Neon and managed PostgreSQL hosting remain candidates; no database project or production connection is configured yet.

## Initial migration

`apps/api/database/migrations/0001_core.sql` establishes the initial marketplace entities:

- users and role assignments
- pandit profiles and verification status
- service categories, services and pandit service offerings
- pandit service-area coverage
- bookings and scheduling
- payment transactions
- auditable financial ledger entries
- administrative audit logs

Money is stored as integer paise, never floating-point rupees. The initial schema uses INR and Asia/Kolkata defaults, while timestamps are stored as timezone-aware values.

## Important operational rules

- Never seed real customer or pandit personal data.
- Do not store raw identity documents in database rows; use private object storage with controlled access.
- Payment status must be driven by verified provider webhooks and reconciliation, not a browser redirect.
- Ledger entries require unique idempotency keys.
- Commission, pandit payable, gateway fees, taxes and refunds are separate entry types.
- Restrict audit-log access and never store passwords, OTPs, secrets or full payment credentials in metadata.
- Review every migration on a non-production database and test backup/restore before production use.

## Not yet implemented

The API does not yet connect to PostgreSQL. There is no database URL, ORM/driver, migration runner, authentication implementation, or live database. These are separate next steps after selecting and provisioning the project database.
