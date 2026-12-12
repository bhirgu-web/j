# First Super Admin bootstrap runbook

This is an out-of-band, one-time operator command. It is not an HTTP endpoint and must never be exposed through the customer or admin web UI.

## Preconditions

1. Use only the dedicated Karma Phal Jyotish PostgreSQL database.
2. Deploy the application code from the approved release branch.
3. Apply and verify migrations `001_identity_authentication.sql`, `002_super_admin_role.sql`, `004_admin_mfa_foundation.sql`, and `006_admin_mfa_runtime.sql`.
4. Supply the database URL and bootstrap values through a trusted server-side secret manager or protected one-time execution environment. Do not put passwords in source control, browser variables, URLs, chat, or shell history.
5. Generate a unique password of at least 16 characters. Keep it in the secret manager and rotate it after first sign-in if your operational policy requires.

## Required environment

- `DATABASE_URL`: dedicated project database connection string.
- `KPF_EXPECTED_DATABASE_NAME`: exact PostgreSQL database name expected for this project.
- `KPF_EXPECTED_DATABASE_HOST`: exact hostname from the database connection URL.
- `KPF_CONFIRM_SUPER_ADMIN_BOOTSTRAP=CREATE_FIRST_SUPER_ADMIN`: explicit operator confirmation.
- `KPF_BOOTSTRAP_ADMIN_EMAIL`: new administrator email address.
- `KPF_BOOTSTRAP_ADMIN_DISPLAY_NAME`: display name, maximum 120 characters.
- `KPF_BOOTSTRAP_ADMIN_PASSWORD`: unique password, 16–128 characters.

## Execute

From the repository root:

```sh
pnpm --filter @karma-phal/api bootstrap:super-admin
```

The command obtains a PostgreSQL advisory transaction lock, checks that the required migrations and role records exist, refuses to run if any Super Admin already exists, refuses to modify an existing account, verifies the connected database name and host, creates a new active account, assigns both `admin` and `super_admin`, and writes an audit event in the same transaction.

It prints only the newly created user UUID. It never prints the password or password hash.

## Mandatory first-login steps

1. Sign in using the bootstrap account.
2. Enroll an authenticator using the Admin MFA enrollment flow.
3. Confirm enrollment with a current TOTP code.
4. Store the one-time recovery codes offline in an approved secret vault.
5. Sign out and sign in again, then verify that privileged routes deny access until the new session completes MFA.
6. Remove the one-time bootstrap environment values from the execution environment.

## Safety boundaries

- The command refuses to run without the exact confirmation value.
- It refuses to reuse or elevate an existing email account.
- It refuses to run if a Super Admin is already assigned.
- It verifies both the expected database hostname and the connected database name before creating anything.
- It does not expose a public bootstrap API.
- It does not mark the email as verified.
- It does not bypass MFA; privileged API routes remain protected by the MFA freshness guard.
- Never run this against Silku, a local developer database containing unrelated data, or any database other than the dedicated Karma Phal Jyotish project database.
