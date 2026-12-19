# Database Foundation

## Current implementation

The API includes a PostgreSQL connection pool and a migration runner. A dedicated Karma Phal Jyotish database must be provisioned separately from Silku before configuring DATABASE_URL or applying migrations. No database project or production connection is configured yet.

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

## Connection configuration

Set `DATABASE_URL` only in a local untracked environment file or the selected hosting provider's secret manager. Optional pool settings are validated and bounded:

| Variable | Default | Allowed range |
|---|---:|---:|
| `DB_POOL_MAX` | 5 | 1–20 |
| `DB_CONNECTION_TIMEOUT_MS` | 5000 ms | 1000–30000 ms |
| `DB_IDLE_TIMEOUT_MS` | 30000 ms | 1000–300000 ms |
| `DB_QUERY_TIMEOUT_MS` | 5000 ms | 1000–30000 ms |

TLS is enabled by default according to the PostgreSQL driver/provider configuration. Set `DATABASE_SSL=false` only for a trusted local database, never as a general production workaround.

## Migration operation

Run `pnpm --filter @karma-phal/api db:migrate` only after confirming the target database is the dedicated Karma Phal database and reviewing the SQL migration. The runner obtains a PostgreSQL advisory lock, applies each migration in a transaction, and records applied filenames in `schema_migrations`.

Do not run migrations against production until a staging migration, backup, restore test, rollback/recovery procedure and release approval are complete. The runner does not automatically reverse a committed migration; recovery may require a reviewed forward-fix migration or a verified restore.

## Backup and recovery

Follow `docs/DATABASE-RECOVERY.md` for the provider-neutral backup, restore-drill and incident-recovery procedure. Backup/PITR configuration and a successful restore drill are prerequisites for production readiness; none is currently verified.

## Important operational rules

- Never seed real customer or pandit personal data.
- Do not store raw identity documents in database rows; use private object storage with controlled access.
- Payment status must be driven by verified provider webhooks and reconciliation, not a browser redirect.
- Ledger entries require unique idempotency keys.
- Commission, pandit payable, gateway fees, taxes and refunds are separate entry types.
- Restrict audit-log access and never store passwords, OTPs, secrets or full payment credentials in metadata.

## Not yet implemented / verified

- No database provider/project or live connection has been provisioned.
- No backup schedule, point-in-time recovery configuration or restore drill has been verified.
- No production migration or database deployment has been performed.
