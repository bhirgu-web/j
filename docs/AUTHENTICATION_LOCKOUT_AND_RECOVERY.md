# Authentication lockout and recovery policy

## Current server-side login controls

- Password login throttling is shared across Admin, Super Admin, Pandit and Jyotishi portal audiences for the same normalized username.
- Eight failed password attempts in the 15-minute attempt window trigger a 15-minute temporary lockout.
- A successful password login clears the failed-attempt counter after the session is persisted.
- The lockout expires automatically; this implementation does not permanently suspend or disable the user account.
- Failed and successful password-login events are recorded in `auth_login_events`. The event stores a keyed HMAC identifier hash and portal audience, never the submitted username or password.
- The HMAC key is derived from `AUTH_TOKEN_SECRET`; rotating that secret also resets the ability to correlate prior login-attempt identifiers. Keep the secret private and stable during normal operation.

## Recovery

- Wait for the 15-minute temporary lockout to expire, then sign in with the correct password.
- A temporary lockout is not an account suspension. Do not change the user's account status to recover from a login-attempt lockout.
- Admin and Super Admin credential recovery must use the separately approved, identity-verified operator procedure. Do not add a public unauthenticated password-reset endpoint or disclose whether a username exists.
- If the password itself is lost, an authorized operator must follow the approved recovery process and record the action in the administrative audit trail. This repository change does not implement a password-reset workflow.

## Transient security-state cleanup

- An opt-in API worker can remove expired `auth_login_attempts` rows after the later of the 15-minute attempt window or lockout expiry, and expired `kundli_preview_rate_limits` rows only after their 15-minute quota window ends.
- Each cleanup statement is bounded to 500 rows, uses `FOR UPDATE SKIP LOCKED`, and runs under a PostgreSQL advisory lock so multiple API instances do not perform the same cleanup cycle concurrently.
- The worker is disabled unless `SECURITY_TRANSIENT_DATA_CLEANUP_ENABLED=true` is set in the API runtime. When enabled, it runs at startup and then hourly. It is best-effort housekeeping; the throttling logic remains correct even if a sleeping or unavailable instance delays cleanup.
- `auth_login_events` is intentionally untouched. Its retention/archival period must be approved separately under the platform privacy and security policy.

## Production hardening still required

- The current database-backed limit is per normalized username, not per source IP. Add a shared edge/IP limiter (or a centrally coordinated IP + username limiter) before public production traffic to mitigate password spraying and lockout abuse.
- Configure a retention/archival job for `auth_login_events` according to the platform's approved privacy and security retention policy.
- Monitor repeated lockouts and alert operators without exposing raw credentials or usernames in logs.
- Validate the behavior through sandbox/staging E2E tests before enabling public sign-in.
