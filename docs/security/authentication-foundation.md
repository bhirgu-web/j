# Authentication Foundation — Implementation Contract

Status: design baseline; implementation and production verification are pending.

## Scope

This repository is the independent Karma Phal Jyotish platform. Authentication work must not reuse Silku code, credentials, databases, hosting, domains, storage, payment settings, or secrets.

## Account types and lifecycle

- Customer: self-registration, email or mobile verification before sensitive account actions, sign-in, sign-out, profile access, and account recovery.
- Pandit: self-registration with profile and verification-document submission. A pandit account remains `pending_review` and is not publicly bookable until an authorized administrator approves it.
- Administrator: invitation/provisioning only; never public self-registration. Require a strong password, verified recovery channel, and MFA before production launch.
- Platform roles: `customer`, `pandit`, `admin`, and narrowly scoped operational roles. Authorization is enforced by the API, not by frontend visibility.

## Security requirements

1. Store passwords using Argon2id (preferred) or a vetted bcrypt implementation; never plaintext or reversible encryption.
2. Use cryptographically random, opaque session tokens. Store only token hashes in PostgreSQL; rotate on authentication and revoke on logout, password reset, or account disablement.
3. Deliver sessions in Secure, HttpOnly, SameSite cookies in production. Restrict CORS to explicitly configured web origins; never use wildcard origins with credentials.
4. Apply rate limits and generic authentication errors to login and recovery endpoints. Avoid account enumeration.
5. Validate and normalize email/mobile identifiers; enforce database uniqueness. Do not treat an unverified email/mobile as verified.
6. Require explicit authorization checks on every protected API route. Default deny; never trust role values supplied by the client.
7. Record security-relevant events (registration, login success/failure, logout, role changes, pandit verification, password reset, session revocation) without logging passwords, OTPs, tokens, or identity-document contents.
8. Keep secrets in the hosting provider's secret manager. Never commit secrets or production personal data.
9. Add CSRF protection for cookie-authenticated state-changing requests and configure secure cookie attributes.
10. MFA is mandatory for administrators before production use; sensitive admin actions should be auditable.

## Initial PostgreSQL model

- `users`: id, normalized email/mobile, password hash, status, email/mobile verification timestamps, created/updated timestamps.
- `roles` and `user_roles`: controlled role catalogue and many-to-many assignments.
- `pandit_profiles`: user id, public profile fields, verification status, reviewer, review timestamp.
- `sessions`: user id, hashed opaque token, expiry, created/last-seen/revoked timestamps, minimal device metadata.
- `audit_logs`: actor, event type, target, timestamp, request correlation id, and redacted metadata.

Use UUID primary keys, foreign keys, unique constraints, indexes on lookup fields, and UTC timestamps. Store verification-document bytes in a separately secured object store; keep only private object references and review metadata in PostgreSQL.

## API contract (versioned under /api/v1)

- `POST /auth/register/customer`
- `POST /auth/register/pandit`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`
- `POST /auth/recovery/request`
- `POST /auth/recovery/confirm`
- Admin-only pandit review and role-management endpoints.

OTP delivery provider, email/SMS provider, MFA provider, hosting, and production database are deployment decisions. Do not simulate successful delivery or verification in production.

## Acceptance gates

- Unit and integration tests cover password hashing, session creation/rotation/revocation, expiry, role enforcement, pandit approval, rate limiting, and audit redaction.
- Migration applies cleanly to a fresh dedicated Karma Phal Jyotish PostgreSQL database and is safe to rerun.
- CI passes typecheck and builds for both apps.
- Production readiness is not claimed until independent hosting/database secrets are configured, HTTPS and cookie/CORS settings are verified, and end-to-end registration/login/logout flows are tested.
