# Payment Gateway Architecture — Cashfree + Razorpay

## Decision

Karma Phal Jyotish will support both Cashfree Payments and Razorpay through one provider-neutral payment domain. This is an architecture decision, not a claim that either gateway is connected or production-ready.

- Currency for Phase 1: INR only.
- Both providers are independently configurable. Admin may enable/disable each and select the default provider.
- Checkout may show only enabled providers. The default is preselected; the customer may choose another enabled provider where the checkout UI supports it.
- Gateway credentials and webhook secrets are server-side secrets only. Never expose them to browser code, logs, CMS, or database plaintext.
- Separate sandbox and production credentials/configuration. Production mode must be explicit and fail closed when credentials or webhook secrets are missing.
- No automatic cross-gateway retry after an ambiguous result. If a payment is pending/unknown, verify it with the original provider before allowing a new attempt. This prevents duplicate charges.

## Canonical domain model

The platform owns the canonical booking/order and payment records; gateway order/payment IDs are references, not the source of truth.

Suggested records:

- payments: internal UUID, booking/order reference, customer, amount in paise (integer), currency, provider (cashfree or razorpay), provider order/payment IDs, internal status, idempotency key, timestamps.
- payment_attempts: one row per provider attempt; immutable provider, provider order ID, request/response metadata with secrets and personal data redacted, status and timestamps.
- payment_webhook_events: provider, provider event ID or deterministic dedupe key, payload hash, received/processed timestamps, processing result; unique constraint on provider + event identity.
- refunds: internal ID, payment ID, amount in paise, provider refund ID, status, reason, idempotency key and audit metadata.
- financial_ledger_entries: append-only entries for customer collection, platform fee, Pandit payable, refunds, adjustments and payouts. Never calculate balances from mutable booking status alone.

Use integer paise for all monetary arithmetic; never use floating-point amounts. Snapshot the price, tax, discount, platform fee, Pandit share and refund policy at booking/payment time.

## Provider adapter contract

Implement separate adapters behind one interface:

- CashfreePaymentProvider
  - Create provider order on the server and return only the hosted checkout/session data needed by the client.
  - Verify webhook signature against the exact raw request body and Cashfree timestamp/signature headers.
  - Fetch provider order/payment status server-to-server before confirming a critical booking.
  - Support refund creation and refund-status reconciliation.
- RazorpayPaymentProvider
  - Create an Orders API order on the server and return only the public checkout key + order details needed by the client.
  - Verify checkout response signature server-side.
  - Verify webhook signature against the exact raw request body.
  - Confirm captured/paid state using provider API/webhook before confirming a critical booking.
  - Support refund creation and refund-status reconciliation.

The common service owns amount validation, booking association, state transitions, idempotency, ledger posting, audit logs and customer-facing status. Provider adapters must not directly activate bookings or write ledger entries.

## Payment state machine

Internal states: created, pending, authorized, captured, failed, cancelled, refund_pending, partially_refunded, refunded, needs_reconciliation.

Rules:

1. A booking slot is held transactionally with an expiry before checkout is started.
2. Server calculates amount from the authoritative service/booking price; never trust client amount.
3. Provider order creation uses an internal idempotency key and stable internal payment ID.
4. A browser redirect or client callback is not proof of payment.
5. A booking becomes confirmed only after a verified provider webhook or server-to-server status check proves successful capture/paid status.
6. Webhook events are signature-verified, durably stored, deduplicated, and processed idempotently. Acknowledge only after durable receipt.
7. Duplicate/out-of-order events must not regress a terminal payment state or confirm a booking twice.
8. A timeout or missing callback becomes needs_reconciliation/pending, not failed by assumption.
9. Never automatically start payment with the other gateway while the first attempt could still settle. First query the original provider and resolve its status.
10. Refunds are separate stateful records. Partial refunds are supported only when the booking/service policy permits them; every refund is reconciled against provider status.

## Booking, commission and settlement

- Customer payment is collected by the platform merchant account.
- Platform fee, taxes and Pandit payable are snapshotted and posted to an append-only ledger after verified capture.
- Phase 1 Pandit payouts are Admin-approved/manual settlements with reconciliation; do not promise instant split settlement or automated payouts until the applicable gateway product, merchant approval, KYC, bank verification and payout API are separately configured and tested.
- A booking cancellation/refund must reverse or adjust ledger entries with compensating entries; never delete financial history.
- Pandit cannot receive a payable balance or payout before the booking is completed and the refund/dispute window and operational policy are satisfied.
- Admin refund/payout actions require dedicated permissions, reason, audit trail and maker-checker approval for high-value or exceptional cases.

## Security and operational requirements

- Store credentials in deployment secret management only; separate sandbox and live keys.
- Verify signatures with constant-time comparison and exact raw request bytes. Do not parse/re-serialize webhook JSON before signature verification.
- Enforce HTTPS, strict provider callback routes, request-size limits, rate limits and replay/deduplication controls.
- Redact API keys, secrets, tokens, full payment instruments and unnecessary personal data from logs.
- Keep webhook event inbox and processing status so failed events can be safely retried.
- Run scheduled reconciliation against provider APIs for pending/unknown payments, refunds and settlements.
- Alert Admin on mismatches, duplicate captures, unresolved pending payments and webhook processing failures.
- Do not store card numbers, CVV, UPI PIN, net-banking credentials or OTPs.
- Test sandbox success, failure, abandonment, delayed webhook, duplicate webhook, out-of-order events, invalid signature, timeout, partial/full refund and reconciliation before production.

## Admin controls

Admin payment settings should expose:

- Enable/disable Cashfree and Razorpay independently.
- Select default gateway from enabled providers.
- Show environment (sandbox/live), credential-configured status (never reveal secrets), webhook health and last successful reconciliation.
- Configure refund policy and settlement approval rules with permission checks and audit logs.

A provider cannot be enabled for live checkout until its live credentials, webhook secret, account KYC/approval, callback configuration and end-to-end live verification are complete.

## Official integration references

- Cashfree hosted checkout / create order / payment status / webhook flow: https://www.cashfree.com/devstudio/preview/pg/web/checkout
- Cashfree Node SDK and webhook signature verification: https://github.com/cashfree/cashfree-pg-sdk-nodejs
- Razorpay hosted checkout integration steps: https://github.com/razorpay/razorpay-website/blob/master/docs/payments/payment-gateway/web-integration/hosted/integration-steps.md
- Razorpay payment best practices (signature verification, captured status and webhooks): https://razorpay.com/docs/payments/third-party-validation/best-practices/

## Delivery sequence

1. Database migration and provider-neutral payment domain + tests.
2. Cashfree sandbox adapter and webhook inbox.
3. Razorpay sandbox adapter and webhook inbox.
4. Checkout provider selection and payment status page.
5. Refunds, ledger, Admin reconciliation and settlement workflow.
6. Security, duplicate/out-of-order webhook and failure-mode tests.
7. Sandbox end-to-end acceptance; only then request merchant credentials and plan live verification.

No credentials, gateway accounts, webhooks, payment requests or external resources are created by this architecture document.
