# Customer mobile number + OTP authentication

## Approved sign-in method
- Customer sign-in is exclusively Indian mobile number + 6-digit OTP.
- No email/password login is exposed for customers.
- Mobile numbers are normalized to E.164 (+91xxxxxxxxxx).
- The Customer website stores the session in an HttpOnly, Secure-in-production, SameSite=Lax cookie. The raw bearer token is not exposed to browser JavaScript.

## Implemented
- API routes: `POST /api/v1/customer/auth/send-otp`, `POST /api/v1/customer/auth/verify-otp`, `GET /api/v1/customer/auth/me`, `PATCH /api/v1/customer/auth/profile`, `POST /api/v1/customer/auth/logout`, and customer-owned address list/create/update/delete endpoints under `/api/v1/customer/auth/addresses`.
- MSG91 SendOTP v5 adapter: sends a cryptographically generated 6-digit OTP using the configured approved template; backend validates and stores only a keyed HMAC of the OTP.
- Five-minute OTP expiry, single use, five verification attempts, 60-second resend cooldown.
- Phone-based and client-network rate limits (5/hour per phone; 20/hour per IP hash).
- Advisory lock serializes concurrent sends to the same mobile number.
- Customer account/role/profile are created on successful verification; existing non-customer or suspended accounts cannot be taken over.
- Signed 8-hour customer session is persisted as a token hash in `auth_sessions`.
- Customer web login at `/login`, profile page at `/account`, same-origin server-side proxy routes and logout.
- Customer profile fields: full name, preferred language, optional date of birth.
- Audit event records successful mobile verification.
- Customer address book supports owner-scoped list/create/update/delete and a single default address per customer.
- OTP requests opportunistically remove OTP challenges and rate-limit records older than 24 hours; timestamp indexes support cleanup queries.

## MSG91 setup required before SMS can be sent
1. Create/verify a MSG91 account and complete the required sender/DLT registration for India.
2. Create an OTP template in MSG91's OTP section with the `##OTP##` placeholder and complete template/DLT mapping.
3. Set the private API runtime variables `MSG91_AUTH_KEY`, `MSG91_OTP_TEMPLATE_ID`, `AUTH_TOKEN_SECRET` (32+ random characters), and a separate `OTP_HASH_SECRET` (32+ random characters).
4. Never place these secrets in GitHub, browser environment variables, or frontend bundles.

The adapter calls MSG91's official SendOTP v5 endpoint, passes the generated OTP, and requires a `type: success` response before reporting delivery accepted. MSG91 documentation: [SendOTP](https://docs.msg91.com/otp/sendotp), [Verify OTP](https://docs.msg91.com/en/otp/verify-otp), [India DLT checklist](https://msg91.com/en/help/dlt-registration-in-india/dlt-debugging-checklist).

## Not yet complete / not LIVE
- The migration `0007_customer_mobile_otp.sql` has been committed but has not been applied to any database.
- No MSG91 account, approved template, DLT setup, or credentials have been configured; SMS delivery therefore remains disabled until the owner completes provider setup.
- No dedicated Karma Phal Jyotish database, hosting, or domain has been provisioned.
- Automated unit/integration tests and browser end-to-end tests are still pending.
- Automated unit/integration tests and browser end-to-end tests are still pending.
- Do not apply this migration to any database until it is confirmed to belong exclusively to Karma Phal Jyotish.
