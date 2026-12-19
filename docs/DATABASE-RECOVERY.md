# Database Backup and Recovery Runbook

## Status and scope

This is a provider-neutral operational procedure for the Karma Phal database. It is a readiness checklist, not evidence that backups or point-in-time recovery are enabled. No production database has been provisioned.

Never use Silku credentials, databases, storage, hosting workspaces or backups for Karma Phal.

## Decisions required before production

The owner and engineering lead must approve and record:

- Recovery point objective (maximum acceptable data loss).
- Recovery time objective (maximum acceptable service interruption).
- Backup retention period and regional/data-residency requirements.
- Who can create, read, restore and delete backups.
- Whether point-in-time recovery (PITR) is supported and enabled by the selected provider.
- The escalation contact and incident communication channel.

Do not invent these values during deployment. The business owner must set them based on operational and legal requirements.

## Backup controls

Before production launch:

1. Enable automated managed backups and PITR where supported by the selected PostgreSQL provider.
2. Confirm backup frequency, retention, encryption at rest and in transit, and backup region.
3. Restrict backup access to named operators; require MFA and least privilege.
4. Keep backup credentials and database credentials in the provider secret manager, never in Git.
5. Ensure backup deletion protection or equivalent safeguards are enabled where available.
6. Record provider backup identifiers and timestamps in the restricted operations log; never publish credentials or customer data.
7. Alert on backup failures, missed backup windows, storage/retention policy changes and unexpected privileged access.

A successful backup job is not proof of recoverability. A restore drill is mandatory.

## Restore drill (staging only)

Perform before launch and at an approved recurring interval:

1. Open a change/incident record and identify the approved backup snapshot or PITR timestamp.
2. Provision an isolated, access-restricted staging database. Do not restore customer data into an unprotected developer database.
3. Restore the selected backup using the provider's documented procedure.
4. Verify PostgreSQL accepts connections and record the restored timestamp and backup identifier.
5. Compare schema migration records with the expected release. Check critical tables, constraints, indexes and row-count sanity without exporting personal data.
6. Run application health/readiness checks and a minimal authenticated smoke test with synthetic accounts.
7. Validate financial ledger consistency and payment reconciliation using synthetic/test records only.
8. Record elapsed restore time, observed recovery point, errors, and remediation actions.
9. Securely dispose of the temporary restore after approval, following the provider's deletion procedure.

Never run a restore drill against production or overwrite production data as part of routine testing.

## Production recovery procedure

Production recovery is a separately approved incident action:

1. Declare the incident, appoint an incident lead and stop risky writes if necessary.
2. Preserve logs and identify the suspected failure window.
3. Select the recovery point with the incident lead and data owner; consider bookings, payment webhooks and ledger events that occurred after that point.
4. Obtain explicit approval before restoring or promoting a database.
5. Restore to a new isolated database first when the provider supports it. Validate schema, application compatibility, financial reconciliation and data integrity.
6. Plan DNS/connection-secret cutover, application restart and rollback path before switching traffic.
7. Resume writes only after the incident lead approves the validation results.
8. Reconcile payment-provider events and ledger entries idempotently; never assume a database restore reverses external payments.
9. Record decisions, timestamps, data-loss estimate, customer impact and follow-up actions.

## Migration recovery

The migration runner applies each migration transactionally and records its filename in `schema_migrations`. It does not provide automatic down migrations. If a migration fails, inspect the transaction outcome and logs before retrying. For a committed but defective migration, prefer a reviewed forward-fix migration unless an approved restore is safer. Never manually delete migration history to force a rerun without a reviewed recovery plan.

## Evidence required for sign-off

- [ ] Approved RPO and RTO.
- [ ] Provider backup/PITR configuration screenshot or export stored in restricted operations records.
- [ ] Retention and encryption settings verified.
- [ ] Backup failure alert tested.
- [ ] Successful staging restore drill with measured recovery time.
- [ ] Application and financial reconciliation checks passed.
- [ ] Named owner and recurring drill schedule approved.

Until all evidence exists, mark database disaster recovery as **not production-ready**.
