# Security and Privacy Baseline

## Non-negotiable rules

- Never commit API keys, passwords, access tokens, private keys, OTPs, payment secrets, database URLs or production exports.
- Never use real customer birth details, identity documents or payment data in test fixtures.
- Do not expose pandit verification documents or customer records through public URLs.
- Do not trust client-side role checks; authorize every protected API request server-side.
- Do not mark a payment successful based only on a browser redirect. Verify signed provider webhooks and reconcile payment state.
- Do not store card data; use the payment provider's hosted/approved payment flow.

## Access control

- Apply least privilege to customer, pandit, reviewer, support, finance and administrator roles.
- Require stronger authentication for privileged accounts.
- Record changes to verification status, service pricing, refunds, settlements, permissions and financial records in an append-only audit trail.
- Separate finance approval from routine support actions where operationally feasible.

## Personal data

- Collect only data needed for a stated service.
- Explain why birth date, birth time and birthplace are requested for Jyotish services.
- Restrict access to personal and birth data by role and purpose.
- Define retention, correction, export and deletion processes before launch.
- Obtain appropriate consent for notifications and third-party sharing.

## Payments and marketplace finance

- Verify webhook signatures and event timestamps.
- Make webhook processing idempotent and resistant to replay.
- Keep platform commission, pandit payable, gateway fees, taxes and refund liabilities distinct.
- Reconcile provider settlements with internal ledger entries.
- Do not promise automated partner payouts until the payment provider approves and the complete settlement flow is tested.

## Release checklist

- [ ] Dependency and secret scan
- [ ] Authentication and authorization tests
- [ ] Input validation and rate-limit tests
- [ ] Payment webhook signature and replay tests
- [ ] Private file access tests
- [ ] Backup and restore test
- [ ] Error/log review for personal-data leakage
- [ ] Production smoke test and rollback plan

## Authorization implementation boundary

The API contains an opt-in `@Roles(...)` decorator and `AuthorizationGuard` primitive. The guard fails closed for role-protected routes when the request has no valid principal or the principal lacks an explicitly required role. It does not grant implicit privileges to `super_admin`; each protected route must declare its intended roles.

**This is not a complete authentication system.** The current API does not yet validate a session or JWT and does not establish a trusted `request.user`. Do not register this guard globally or treat a caller-supplied request object as authenticated. Before applying it to real routes, implement and test trusted credential verification (signature/issuer/audience/expiry or server-side session lookup), principal construction from server-controlled identity/role records, session revocation, and authentication rate limits. Role assignment must remain server-controlled. Add object-level ownership checks separately; role membership alone must not grant access to another customer's records.

## OTP challenge baseline

The OTP challenge service stores only an HMAC-SHA256 digest keyed by the server-side `OTP_PEPPER`. Configure a unique, high-entropy value of at least 32 bytes in the deployment secret manager; do not commit it or reuse it across environments. Challenges expire after five minutes, allow at most five verification attempts, and issuance is limited to three challenges per destination in a rolling ten-minute window using a PostgreSQL transaction-scoped advisory lock. A challenge is consumed on successful verification and invalidated if delivery fails. The service does not log or return OTP values.

The delivery dependency is an explicit provider-neutral port. No SMS/email provider is configured or claimed to be live. Do not expose OTP endpoints or enable this service in the application module until a vetted delivery adapter, destination ownership checks, request-origin/CSRF protections, and end-to-end abuse controls are connected and tested. Never add a development OTP bypass.
