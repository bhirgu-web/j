# Privileged account provisioning and administrator MFA

## Security decision

There is intentionally no public registration, HTTP bootstrap, or self-service role escalation route for `admin` or `super_admin`.

The first privileged account must be provisioned out-of-band by an authorized database operator after independently verifying the intended account owner. The operation must:
1. Identify the account by its immutable user UUID, not an untrusted email supplied to an API.
2. Confirm the account is active and controlled by the intended operator.
3. Assign only the minimum required role (`admin` or `super_admin`).
4. Record who authorized the operation, ticket/change reference, timestamp, and target UUID in the protected operational record.
5. Require MFA enrollment and successful MFA verification before any privileged route is enabled.

Never put a bootstrap secret in source control, a URL, a request body, or a client-side environment variable. Never create an unauthenticated bootstrap endpoint.

## MFA storage contract

Migration `004_admin_mfa_foundation.sql` adds:
- Session MFA verification timestamp and method.
- One encrypted TOTP secret per user, using authenticated encryption (AES-256-GCM is the intended implementation).
- A key-version field to support controlled key rotation.
- One-way SHA-256 recovery-code hashes with single-use timestamps.

The encryption key must be supplied only through a managed server-side secret, be independent of the database, and never be logged. TOTP secrets must never be returned after enrollment confirmation. Recovery codes must be displayed only once, stored as hashes, and consumed atomically.

## Required runtime behavior before production

This migration is storage foundation only. It does **not** implement enrollment, TOTP verification, recovery-code redemption, MFA session issuance, admin route enforcement, or a secure bootstrap operator command. Do not grant privileged roles or expose admin features until a follow-up implementation has:
- RFC 6238 TOTP with a narrow clock-skew window and constant-time code comparison.
- Single-use enrollment challenges and explicit confirmation before enabling MFA.
- Single-use recovery codes with atomic consumption and audit events.
- Fresh MFA verification on login or step-up before privileged actions.
- A guard that denies admin/super_admin requests unless the current session has recent MFA verification.
- Session revocation after MFA reset/disable and role changes.
- Rate limits and audit events for enrollment, failed verification, recovery, reset, and role assignment.
- Integration tests proving customers and Pandits cannot access privileged routes and a password-only admin session is denied.

## Operational boundary

No database migration has been run by this change. No account or role has been provisioned. No deployment has occurred.


## Runtime endpoints (PR #15)

All endpoints require an authenticated account with the `admin` or `super_admin` role and a trusted browser Origin:
- `POST /api/v1/auth/admin/mfa/enroll`: starts a 10-minute enrollment and returns a one-time TOTP secret plus an `otpauth://` URI. Show it only to the authenticated administrator and do not log or persist it in browser storage.
- `POST /api/v1/auth/admin/mfa/confirm`: body `{ "code": "123456" }`; confirms the authenticator and returns ten recovery codes once.
- `POST /api/v1/auth/admin/mfa/verify`: verifies a TOTP after password login and marks that session MFA-verified.
- `POST /api/v1/auth/admin/mfa/recovery`: consumes one recovery code atomically and marks that session MFA-verified.

Set `ADMIN_MFA_ENCRYPTION_KEY` to a randomly generated 32-byte key encoded as 64 hexadecimal characters, and `ADMIN_MFA_KEY_VERSION` to a non-secret version label. Keep the key in the server-side secret manager, independent from the database. A key-version mismatch intentionally fails closed and requires a controlled key rotation procedure.

Privileged `admin` and `super_admin` routes using `RolesGuard` require a session verified within the previous 10 minutes. Recovery-code use is accepted for session step-up but the user should regenerate recovery codes through a separately authenticated recovery-management flow before production.

The API also exposes `GET /api/v1/auth/admin/mfa/status` to report enrollment and current-session assurance, and password login returns `adminMfaRequired` for privileged accounts. TOTP counters are stored and consumed monotonically to prevent reuse of an already accepted time-step code.\n\nThis runtime implementation still requires integration tests against a disposable PostgreSQL database, operational key rotation and recovery procedures, and a review of all privileged controllers to ensure they actually use `AuthGuard` followed by `RolesGuard`. Do not activate production privileged access until those gates pass.
