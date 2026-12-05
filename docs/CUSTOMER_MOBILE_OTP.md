# Customer mobile number + OTP authentication

## Approved customer sign-in method
- Mobile number + one-time password (OTP) only.
- Email/password login is not part of the Customer sign-in experience.
- Normalize Indian mobile numbers to E.164 (+91...) and validate before sending.
- A verified mobile number is the customer's primary sign-in identifier.

## Data model
Migration `0007_customer_mobile_otp.sql` adds:
- `users.phone_verified_at` and `users.last_login_at`.
- `customer_profiles` for customer-specific profile information.
- `customer_addresses` for multiple Indian delivery/service addresses and one default address.
- `customer_otp_challenges` for short-lived, single-use OTP challenges with attempt limits.
- `customer_otp_rate_limits` for server-side throttling.

## Security requirements before enabling OTP
- Generate OTPs with a cryptographically secure random generator.
- Store only an HMAC/keyed hash of each OTP; never store or log the plaintext OTP.
- OTP expires after 5 minutes, is single-use, and permits at most 5 verification attempts.
- Enforce resend cooldown and rate limits by both phone number and client network identity.
- Return generic responses that do not reveal whether a phone number already has an account.
- Consume OTP and create/resolve the customer account in one database transaction.
- Issue a random session token; store only its hash in the database; use short-lived, revocable sessions.
- Never trust a customer ID supplied by the browser; derive identity from the authenticated session.
- Use HTTPS and a vetted SMS gateway. Do not expose OTP in production responses, browser storage, analytics or logs.
- Add CAPTCHA or equivalent abuse controls before public launch.

## SMS provider decision
The schema is provider-neutral. No SMS gateway has been selected or connected yet. Before real OTP delivery, select an India-compliant provider and configure its credentials privately in the dedicated Karma Phal Jyotish runtime. Do not reuse any credentials or services from Silku.
The provider adapter must have delivery receipts/error handling, timeout/retry policy, template/DLT configuration where applicable, and masked phone-number logging.

## Delivery status
- Approved: mobile number + OTP only.
- Added: database migration foundation for OTP challenges, customer profiles and addresses.
- Not yet implemented: OTP API, SMS provider adapter, Customer web login/registration screens, session proxy, profile/address APIs, automated abuse/security tests.
- Not LIVE: no dedicated database, SMS provider, hosting or domain has been provisioned. Do not apply migrations to any database until it is confirmed to belong exclusively to Karma Phal Jyotish.
