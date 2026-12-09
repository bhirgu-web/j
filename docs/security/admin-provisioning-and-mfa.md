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

## MFA storage and runtime

Migration `004_admin_mfa_foundation.sql` creates encrypted TOTP credential storage and one-way recovery-code hashes. Migration `006_admin_mfa_runtime.sql` adds enrollment expiry, atomic per-account attempt limits, and the last accepted TOTP counter.

Runtime behavior in PR #15:
- RFC 6238 TOTP with a six-digit code and a narrow ±1 time-step window.
- AES-256-GCM encrypted TOTP secrets, bound to the account UUID with authenticated associated data.
- A ten-minute enrollment expiry; confirmation is required before MFA becomes enabled.
- Ten high-entropy recovery codes, stored only as SHA-256 hashes and consumed once.
- Previously issued recovery codes are invalidated when MFA is re-enrolled.
- TOTP counters are consumed monotonically to prevent OTP replay.
- MFA attempts are atomically counted in PostgreSQL; five attempts are allowed per 15-minute window and the next attempt is throttled.
- Audit events for enrollment, enablement, verification, and recovery.
- Admin and Super Admin routes protected by `RolesGuard` require MFA verification within the previous ten minutes.
- Authentication endpoints and every cookie-authenticated mutation protected by `AuthGuard` reject missing, opaque, or untrusted Origin headers. Production requires an exact configured `WEB_ORIGIN`.
- MFA endpoint responses carry `Cache-Control: no-store, private` so authenticator secrets and recovery codes are not cached.

## Runtime endpoints

All endpoints require an authenticated account with the `admin` or `super_admin` role:
- `GET /api/v1/auth/admin/mfa/status`: reports enrollment and current-session assurance.
- `POST /api/v1/auth/admin/mfa/enroll`: starts a ten-minute enrollment and returns a one-time TOTP secret plus an `otpauth://` URI.
- `POST /api/v1/auth/admin/mfa/confirm`: accepts `{ "code": "123456" }`, confirms the authenticator, and returns ten recovery codes once.
- `POST /api/v1/auth/admin/mfa/verify`: verifies TOTP after password login and marks that session MFA-verified.
- `POST /api/v1/auth/admin/mfa/recovery`: consumes one recovery code and marks that session MFA-verified.
- `POST /api/v1/auth/admin/mfa/rotate-keys`: Super Admin only; requires recent MFA and re-encrypts all stored MFA credentials to the active key version.

The TOTP secret and recovery codes must be displayed only to the authenticated administrator. Do not log them or persist them in browser storage.

## Server configuration

- `ADMIN_MFA_ENCRYPTION_KEY`: 32 random bytes encoded as 64 hexadecimal characters, stored only in the server-side secret manager.
- `ADMIN_MFA_KEY_VERSION`: non-secret active key version label.
- `ADMIN_MFA_ENCRYPTION_KEYS`: optional JSON object mapping every retained key version to its 64-character hexadecimal AES-256 key. Example shape only: `{"key-v1":"<64-hex-secret>","key-v2":"<64-hex-secret>"}`. When this keyring is configured, the legacy single-key variable is ignored. Keep old keys available until all credentials encrypted with them have been re-encrypted and verified.
- `WEB_ORIGIN`: exact comma-separated frontend origin allowlist; production fails closed when missing.

The encryption key must be independent of the database and never logged. A credential whose key version is absent from the configured keyring fails closed.

### MFA encryption-key rotation

1. Generate a new independent 32-byte key in the secret manager and assign a new non-secret version label.
2. Deploy `ADMIN_MFA_ENCRYPTION_KEYS` containing both the old and new keys, while keeping `ADMIN_MFA_KEY_VERSION` set to the old active version. Verify all API instances have loaded the keyring.
3. Change `ADMIN_MFA_KEY_VERSION` to the new version and restart/redeploy the API. New enrollments now use the new key; existing credentials remain decryptable with the old key.
4. Sign in as a `super_admin`, complete MFA verification, then call `POST /api/v1/auth/admin/mfa/rotate-keys`. This operation requires a Super Admin session with MFA verified within the last ten minutes. It re-encrypts credentials one at a time using optimistic version checks, so it can safely be retried after an interrupted run.
5. Confirm the endpoint reports the expected rotated count and query the database to verify no credential still references the old key version. Retain the old key until this verification is complete.
6. Remove the old key from the keyring only after the database confirms zero remaining references. Keep a separately protected, time-limited backup according to the organization's key-retention policy.

If the rotation fails because a key is missing or ciphertext authentication fails, do not remove any key. Restore the required old key and investigate. The operation does not print secrets. Each completed run writes an audit event with the active version and credential counts.

### Lost authenticator / emergency reset

There is deliberately no public or self-service MFA reset endpoint. A lost-device reset must be performed as a separately authorized, out-of-band database operation after independent identity verification and approval by a second operator. Revoke all active sessions, invalidate every unused recovery code, disable the existing MFA credential, record the ticket and operator identities in the protected audit/operations record, then require a fresh login and new MFA enrollment before restoring privileged access. Never ask a user to send a TOTP secret or recovery code to support.

## Authorization inventory

The current API controller inventory has:
- `PanditReviewController`: uses `AuthGuard` then `RolesGuard`; reviewer can list/reject; admin or super_admin can approve. Admin and super_admin requests also require recent MFA. All POST actions inherit fail-closed Origin checks from `AuthGuard`.
- `PanditApplicationController`: uses `AuthGuard`; customers can create and read only their own application. The POST application action inherits fail-closed Origin checks from `AuthGuard`.
- `AdminMfaController`: uses `AuthGuard`; service methods independently verify the database-derived admin/super_admin role.
- `AuthController`: login, registration, logout mutations enforce the shared trusted-Origin policy.
- `HealthController`: public liveness/readiness endpoints only.

The Pandit review module imports AuthModule so the exported guards are available through Nest dependency injection.

## Validation

Unit tests cover RFC TOTP vectors, Base32 handling, encrypted-secret account binding, recovery-code hashing, Origin validation, and MFA freshness enforcement.

A PostgreSQL integration test creates a unique temporary schema in the database named by `TEST_DATABASE_URL`, applies the actual migrations 004 and 006, then tests enrollment, TOTP replay prevention, one-use recovery codes, attempt throttling, and recovery-code invalidation on re-enrollment. The test drops only its own generated schema. Use a dedicated disposable test database; never point `TEST_DATABASE_URL` at production.

## Remaining production gates

- Run the complete CI suite and PostgreSQL integration test against a disposable database.
- Review the actual deployment's `WEB_ORIGIN`, MFA encryption key, and key version configuration.
- Implement an audited operator-only privileged account provisioning procedure; no admin account is created by this PR.
- Implement and rehearse the documented dual-operator MFA reset and session-revocation runbook.
- Recheck the controller inventory whenever new privileged routes are added.
- Complete independent security review before granting production admin/super_admin roles.

No database migration has been run against a project database, no privileged account has been provisioned, and no production deployment has occurred.


## Lost-device MFA recovery (dual approval)

Administrator MFA reset is an exceptional, two-person operation. A Super Admin with fresh MFA (within ten minutes) creates a request for a different active administrator, with a 20–500 character reason. A second Super Admin with fresh MFA must approve or reject it; the requester cannot decide their own request. Requests expire after 30 minutes, and only one pending request is allowed per target account.

Routes (all require an authenticated Super Admin session with fresh MFA and a trusted same-origin request for mutations):
- `GET /api/v1/admin/mfa/recovery-requests/pending`
- `POST /api/v1/admin/mfa/recovery-requests/:userId/request` with `{ "reason": "..." }`
- `POST /api/v1/admin/mfa/recovery-requests/:requestId/approve`
- `POST /api/v1/admin/mfa/recovery-requests/:requestId/reject` with `{ "reason": "..." }`

Approval deletes the target's MFA credential (recovery-code hashes cascade with it), revokes every active target session and clears session MFA assurance. The administrator must sign in again and enroll a new authenticator. The approval, request and rejection actions are audited. The requester and approver are always distinct. Do not use database-side manual deletes as a recovery procedure.
