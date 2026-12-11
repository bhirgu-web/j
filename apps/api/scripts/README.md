# Manual Super Admin bootstrap

`pnpm --filter @karma-phal/api admin:bootstrap` runs `scripts/bootstrap-admin.ts` as a one-off CLI task. It is not part of API startup and must never be exposed as an HTTP endpoint.

## Staging-only operating procedure

1. Confirm the selected Render service is the Karma Phal Jyotish **staging API** and verify its database is the staging database. Do not run this procedure against production or Silku resources.
2. Use a private Render Shell/session or another approved private execution environment. Do not put credentials in Git, PR comments, chat, shell command arguments, build logs, or public environment output.
3. Supply `DATABASE_URL`, `ADMIN_BOOTSTRAP_USERNAME`, and a newly generated temporary `ADMIN_BOOTSTRAP_PASSWORD` only through that private environment. Do not reuse a password previously shared in chat.
4. Run the command once. The script refuses an existing username, hashes the password with the application's password hasher, creates an active account with `must_change_password=true`, and writes an audit record in a transaction.
5. Verify the account through the protected provisioned-account audit endpoint after the API containing that endpoint has been deployed. The endpoint intentionally does not reveal passwords or password hashes.
6. Sign in through the Super Admin portal and immediately change the temporary password. Password change revokes existing sessions; sign in again with the new password.
7. Remove the temporary bootstrap variables from the private environment after successful creation.

The bootstrap script performs a database write. Do not run this procedure until the operator has explicitly approved the target environment and account details. This document does not authorize a deployment or account creation.
