# Email verification token foundation

This change adds only the provider-neutral token lifecycle. It does not send email, add public endpoints, change registration/login behavior, or mark any account verified.

## Token rules

- 32 cryptographically random bytes, encoded as base64url.
- Only SHA-256 token hashes are stored.
- 30-minute expiry and atomic single-use consumption.
- One-minute per-account issue cooldown.
- Issuance requires an active account, matching email, and an unverified address.
- Verification updates `email_verified_at` only for an active account and only after a valid unexpired token is consumed.

## Integration gate

A trusted delivery adapter and controller endpoints are intentionally not included. The caller of `EmailVerificationService.issue` must deliver the raw token only to the verified account email and must never expose it in an API response or logs. Do not enforce verified-email login policy until delivery, resend, rate limiting, recovery, and existing-account behavior have been tested.

No database was modified by this change; the migration is applied only through the normal reviewed migration pipeline.
