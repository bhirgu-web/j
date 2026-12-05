# Database Foundation

## Decision and current status

The schema is PostgreSQL-compatible and provider-neutral. Karma Phal Jyotish requires its own dedicated database, separate from Silku. Neon or another managed PostgreSQL provider may be selected later. **No database project, production connection, or deployed database has been provisioned.**

The repository includes a PostgreSQL connection service, a migration runner with migration tracking/advisory locking, and SQL migrations. These are code foundations only; they have not been run against a provisioned project database.

## Migration sequence

- `0001_core.sql`: users, roles, pandit profiles and verification, services, service areas, bookings, payment transactions, financial ledger and audit logs.
- `0002_website_management.sql`: theme activation, site settings, feature visibility/enablement, CMS pages/translations/sections and navigation.
- `0003_admin_auth.sql`: usernames, first-login password rotation and hashed server-side auth sessions.
- `0004_admin_permissions.sql`: permission vocabulary, role-permission assignments and granular Admin/Super Admin access.
- `0005_staff_role_permissions.sql`: least-privilege starter permissions for Support, Finance and Verification Reviewer roles.
- `0013_payment_gateway_foundation.sql`: canonical payments, immutable provider attempts, webhook inbox, refunds, payment-linked ledger entries and fixed Cashfree-primary/Razorpay-backup settings.

Money is stored as integer paise, never floating-point rupees. The initial schema uses INR and Asia/Kolkata defaults, with timezone-aware timestamps.

## Authentication and operational rules

- Admin, Super Admin and Pandit have separate login audiences and backend guards.
- Passwords are stored as scrypt hashes; session tokens are signed and their hashes are stored in the database.
- First-login password change is required for bootstrap and staff accounts.
- The one-time Super Admin bootstrap script refuses to overwrite an existing username. Run it only against the dedicated project database using private environment variables.
- Never seed real customer or pandit personal data.
- Do not store raw identity documents in database rows; use private object storage with controlled access.
- Payment status must be driven by verified provider webhooks and reconciliation, not a browser redirect.
- Ledger entries require unique idempotency keys. New payment flows use the canonical `payments` + `payment_attempts` domain; the legacy `payment_transactions` table remains for compatibility.
- Commission, pandit payable, gateway fees, taxes and refunds are separate entry types.
- Restrict audit-log access and never store passwords, OTPs, secrets or full payment credentials in metadata.
- Review every migration on a non-production database and test backup/restore before production use.

## Not yet implemented / not LIVE

No database has been provisioned or migrated. Migration `0013` and the pure gateway-routing decision module are committed on the feature branch, but no provider adapters, health monitor, checkout endpoint, webhook processor or customer/pandit payment workflow is live. Production authentication requires additional MFA, rate limiting, recovery, cross-audience authorization tests and security review. The existing migration and auth code must be tested against a dedicated development database before any LIVE deployment.
