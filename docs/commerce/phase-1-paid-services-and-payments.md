# Phase 1 Paid Services and Commerce Foundation

Status: architecture and delivery contract; no payment provider or production credentials are configured.

## Goal

Launch a small, honest set of paid services as soon as the Karma Phal Jyotish website is ready, so early revenue can help cover operating costs. This work is independent of Silku. Never reuse Silku payment code, credentials, merchant accounts, databases, hosting, domains, or secrets.

## Phase 1 launch scope

Start with services that can be delivered reliably with the current team and reviewed by a qualified practitioner:

1. Basic Kundli report — only after the calculation output has passed the agreed accuracy and review gates. Until then, sell only a clearly labelled practitioner-prepared/manual report, if operationally available.
2. Short Kundli consultation/report — practitioner-reviewed; scope, turnaround time, and included questions must be explicit.
3. Muhurat / Panchang consultation — practitioner-reviewed and location/time-zone specific; do not imply a generic date is universally auspicious.
4. Personal Jyotish consultation — appointment/request based, with practitioner identity and availability disclosed.

Do not launch automated predictions, Dasha, divisional charts, remedies, or any other output as verified until its calculation and interpretation rules have been validated. Do not promise guaranteed outcomes.

## Customer purchase journey

1. Customer opens a service detail page and sees scope, exclusions, price in INR, taxes/fees, expected delivery time, cancellation/refund terms, and practitioner/review status.
2. Customer supplies only the information required for that service. Birth details are sensitive personal data: collect with explicit purpose notice, restrict access, and never expose them in public URLs or logs.
3. Customer reviews the order summary and accepts the terms.
4. Server creates a pending order and a payment attempt with a unique idempotency key.
5. Payment provider checkout is initiated server-side. Browser return/redirect is not proof of payment.
6. A verified provider webhook (or a server-to-server status verification) confirms payment. Only then does the order become paid and enter the fulfilment queue.
7. Customer sees order status and receipt; the practitioner/admin sees only the data needed to fulfil the service.
8. Completion is recorded with delivery timestamp and audit event. Refund/cancellation actions are permission-controlled and audited.

## Core domain model

### service_catalog
- id (UUID), slug (unique), title, description, category
- delivery_mode (digital_report, consultation, appointment, manual_service)
- price_minor_units (integer; INR paise), currency (INR)
- tax configuration reference, active flag, version
- fulfilment_sla, required_input_schema (versioned JSON schema)
- created_at, updated_at

Prices are stored as integer paise, never floating-point rupees. Price and service version are snapshotted into each order so later catalogue edits do not rewrite old purchases.

### orders
- id (UUID), public_order_number (unique, non-sequential opaque/public-safe)
- customer_user_id, service_id, service_version
- status: draft, pending_payment, paid, queued, in_progress, delivered, cancelled, refund_pending, refunded, payment_failed
- customer_input_encrypted_reference (or separately encrypted fields), input_schema_version
- currency, subtotal_minor_units, tax_minor_units, total_minor_units
- terms_version, created_at, paid_at, delivered_at, cancelled_at

### payment_attempts
- id (UUID), order_id, provider, provider_payment_id (unique per provider when present)
- idempotency_key (unique), amount_minor_units, currency
- status: created, pending, succeeded, failed, expired, refund_pending, refunded
- provider_event_id (unique when present), verified_at, created_at, updated_at

Store only the minimum provider metadata required for reconciliation. Never store card numbers, CVV, UPI PIN, or raw payment credentials.

### refunds
- id, order_id, payment_attempt_id, provider_refund_id
- amount_minor_units, reason_code, status, requested_by, approved_by, timestamps

### audit_events
- actor, action, order/payment reference, request correlation id, redacted metadata, timestamp
- Never log full birth data, passwords, session tokens, OTPs, payment secrets, or provider payloads containing personal/payment data.

## Payment invariants (must be enforced server-side)

- The server calculates the payable amount from the active catalogue and a price snapshot. Never trust price, currency, order status, or customer identity supplied by the browser.
- Every payment attempt is tied to one order, amount, and currency. A mismatch is rejected and audited.
- A browser success redirect cannot mark an order paid.
- Webhook signatures must be verified against the raw request body using the provider's official verification procedure and a secret stored in the hosting secret manager.
- Webhook processing is idempotent: the same event delivered repeatedly has one business effect.
- State transitions are explicit and monotonic where possible. A late failure event must not downgrade a verified successful payment.
- A paid order is queued exactly once. Payment confirmation and fulfilment enqueueing must be transactionally safe (outbox pattern or equivalent).
- Refunds are not assumed complete when requested; mark refunded only after provider confirmation.
- Reconciliation must identify pending/unknown payments and compare local attempts with provider status.
- All money values use integer paise and ISO currency codes. Phase 1 supports INR only.

## Access control

- Customer: view only own orders, receipts, and permitted service inputs; request cancellation/refund.
- Pandit: view only assigned paid orders and the minimum data needed for fulfilment; cannot change price/payment state or approve own refund.
- Support: view redacted order/payment status; no access to full birth inputs by default.
- Operations: reconcile payment events and manage queues within explicit permissions; no arbitrary role assignment.
- Admin: manage catalogue and operational exceptions; high-risk refunds/role changes require elevated permission and audit trail.
- Super admin: tightly limited break-glass access with MFA and immutable audit trail.

API authorization is default-deny and enforced server-side. Hiding UI controls is not authorization.

## Phase 1 acceptance gates

### Catalogue and order
- INR prices are displayed consistently and calculated in integer paise.
- Service scope, delivery estimate, cancellation/refund policy, and data-use notice are visible before checkout.
- Order creation snapshots price, tax, terms, service version, and required-input schema.
- Customer cannot read or mutate another customer's order.

### Payments
- Provider is selected only after a separate decision and its current official integration requirements are reviewed.
- Signature verification, idempotency, duplicate webhook, out-of-order event, amount mismatch, timeout, and retry tests pass.
- No payment secret is committed or exposed to frontend builds.
- Success, failure, pending, expiry, cancellation, refund, and reconciliation paths are tested.
- End-to-end test uses provider sandbox/test mode before any production credentials are configured.

### Fulfilment and support
- Only confirmed paid orders enter fulfilment.
- Assignment, status changes, delivery, cancellation, and refunds are auditable.
- Customer receipt and order history are available.
- A manual operational fallback exists for provider outages without falsely marking an unpaid order as paid.

### Launch control
- Launch only services that have a named delivery owner, verified content/calculation method, published price, turnaround time, and refund rule.
- Do not run migrations against a production database until a dedicated Karma Phal Jyotish database is configured and reviewed.
- Do not enable live payments until HTTPS, webhook endpoint, secret storage, reconciliation, support process, and refund permissions are verified.

## Explicitly out of scope for this first increment

- Selecting or integrating a specific payment gateway.
- Live payment credentials or production transactions.
- Automated tax/legal advice; applicable GST and invoice requirements must be confirmed with a qualified accountant.
- Wallets, subscriptions, donations, marketplace payouts, or multi-currency.
- Automated Kundli delivery before the calculation engine passes independent validation.

## Next implementation sequence

1. Approve this service/payment domain contract.
2. Define the service catalogue and order/payment state machine types.
3. Add migrations and repository/service tests on a dedicated branch.
4. Implement provider adapter interface and sandbox integration only after gateway selection.
5. Add admin fulfilment and customer order-history surfaces.
6. Run full CI, security review, and sandbox end-to-end tests before any production launch.
