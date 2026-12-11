# Payment Gateway Architecture — Cashfree Primary, Razorpay Backup

## Locked Phase 1 decision

Karma Phal Jyotish uses a server-controlled, provider-neutral payment domain with a fixed gateway order:

- **Primary: Cashfree.** New payment attempts use Cashfree while its availability monitor does not classify it as down.
- **Backup: Razorpay.** The server automatically routes a new attempt to Razorpay only when Cashfree is confirmed down and Razorpay is enabled and healthy.
- **Customer choice: none.** The checkout UI never displays a gateway selector or provider names as a choice. Gateway selection is internal.
- **INR only** for Phase 1.
- Admin can view health, enable/disable the backup, pause automatic failover, inspect routing history and perform permission-checked operational overrides. Admin cannot change the fixed Cashfree-primary/Razorpay-backup order without a reviewed code/configuration change.

A degraded or unknown health reading is not enough to switch providers; Cashfree remains primary unless the monitor confirms it is down. Health monitoring must use provider status endpoints and bounded internal probes with a configurable failure threshold/cooldown to avoid flapping. The routing module in this stage consumes health state; it does not itself perform network probes.

## Safe failover rules

1. If Cashfree is healthy, degraded or its health is unknown, route new attempts to Cashfree.
2. If Cashfree is confirmed down and Razorpay is healthy, route new attempts to Razorpay automatically.
3. If the original Cashfree attempt is pending, unknown, authorized or otherwise unresolved, do not create a Razorpay attempt. Reconcile the original payment server-to-server and through verified webhooks first.
4. A conclusive provider-infrastructure failure may be retried through Razorpay after the original attempt is confirmed not paid and cannot still settle.
5. A customer decline, invalid payment instrument, insufficient funds, validation error or customer cancellation is not a provider outage and must not trigger failover.
6. Never retry a captured/succeeded payment. Never rely on a browser redirect as proof of payment.
7. If both providers are unavailable, fail closed with a retry-later message; do not create an untracked payment.
8. When Cashfree recovers, the health monitor must pass its recovery threshold/cooldown before new payments return to Cashfree. Existing Razorpay attempts remain bound to Razorpay for reconciliation/refunds.

## Canonical domain model

- `payments`: internal UUID, booking/customer reference, amount in integer paise, INR currency, canonical status, unique idempotency key and timestamps.
- `payment_attempts`: immutable provider per attempt, provider order/payment IDs, status, failure classification, redacted request/response metadata and idempotency key. At most one unresolved attempt per payment.
- `payment_webhook_events`: provider event identity, payload hash, verified payload, durable processing state and unique provider/event identity.
- `payment_refunds`: payment/attempt/provider reference, integer paise amount, provider refund ID, state, reason and idempotency key.
- `financial_ledger_entries`: append-only collection, commission, Pandit payable, gateway fee, tax, refund, payout and adjustment entries. Payment ledger rows link to the canonical payment record.
- `payment_gateway_settings`: one global row fixing Cashfree as primary and Razorpay as backup, with backup enablement, automatic failover switch and sandbox/live mode. No merchant secrets are stored in PostgreSQL.

Money is always integer paise. Snapshot service price, tax, discount, platform fee, Pandit share and refund policy at booking/payment time.

## Provider adapter contract

Implement separate server-side adapters behind one interface:

- Cashfree: create order/checkout session; verify webhook signature against exact raw body and required headers; fetch payment status; create/reconcile refunds.
- Razorpay: create Orders API order; return only public checkout key/order details; verify checkout response and webhook signatures; fetch captured/paid status; create/reconcile refunds.

The common payment service owns amount validation, booking association, idempotency, status transitions, routing, ledger posting, audit logs and customer-facing status. Provider adapters never confirm bookings or post ledger entries directly.

## Payment state and confirmation

Canonical states: `created`, `pending`, `authorized`, `captured`, `failed`, `cancelled`, `refund_pending`, `partially_refunded`, `refunded`, `needs_reconciliation`.

- Hold a booking slot transactionally with expiry before checkout.
- Calculate the payable amount on the server from authoritative service/booking prices.
- A browser redirect/callback is never proof of payment.
- Confirm booking only after verified webhook or server-to-server provider status proves captured/paid.
- Verify signatures using exact raw bytes and constant-time comparison before durable event processing.
- Deduplicate events, handle out-of-order events without regressing terminal states, and acknowledge only after durable receipt.
- Pending/timeout/missing callback becomes reconciliation work, not an assumed failure.
- Refunds are separate stateful records; reconcile every refund with its original provider.

## Booking, commission and settlement

- Collect customer payment into the platform merchant account.
- Snapshot platform fee, tax and Pandit payable and post to append-only ledger only after verified capture.
- Phase 1 Pandit payouts are Admin-approved/manual settlements. Do not promise instant split payouts or automatic payouts until the relevant gateway product, merchant approval, KYC, bank verification and payout APIs are configured and tested.
- Reverse/adjust ledger with compensating entries; never delete financial history.
- Payout requires booking completion and satisfaction of refund/dispute/operational policy.
- Refund/payout actions require dedicated permissions, reason and audit trail; high-value/exceptional cases require maker-checker approval.

## Security and operations

- Keep credentials/webhook secrets in deployment secret management only; separate sandbox and production credentials.
- Never expose secrets to browser code, CMS, logs or database plaintext.
- Enforce HTTPS, callback allowlists, request-size/rate limits, replay protection and event deduplication.
- Redact credentials, tokens, full payment instruments and unnecessary personal data from logs.
- Maintain webhook inbox and reconciliation for pending/unknown payments, refunds and settlements.
- Alert Admin on provider outage, duplicate capture, mismatch, stuck webhook or unresolved payment.
- Do not store card numbers, CVV, UPI PIN, net-banking credentials or OTPs.
- Test success, failure, abandonment, delayed/duplicate/out-of-order webhooks, invalid signatures, timeout, failover, recovery, refunds and reconciliation before production.

## Admin controls

- View Cashfree and Razorpay health, environment, webhook status and last reconciliation without revealing secrets.
- Enable/disable Razorpay backup and pause/resume automatic failover.
- Inspect failover and recovery events.
- Permission-check all manual overrides, refunds and settlements; record audit logs.
- Live checkout remains disabled until merchant account approval/KYC, live credentials, webhook secrets, callback configuration and end-to-end verification are complete.

## Delivery sequence

1. Provider-neutral schema and safe routing decision module with tests.
2. Health monitor with threshold/cooldown and auditable state transitions.
3. Cashfree sandbox adapter/webhook inbox.
4. Razorpay sandbox adapter/webhook inbox.
5. Customer checkout/payment status (no gateway selector), booking confirmation.
6. Refunds, append-only ledger, Admin reconciliation and manual settlement.
7. Security/failure-mode tests and sandbox end-to-end acceptance.
8. Only then configure merchant credentials and plan live verification.

No gateway account, credentials, webhooks, payment request or external resource is created by this repository change.


## Phase 1 consultation coin controls (approved)

Consultations with verified Pandits use a prepaid customer coin wallet. The wallet is separate from direct INR checkout for products and other paid services.

- The customer must have a configured minimum coin balance before a consultation can start.
- During an active consultation, the server is authoritative for balance and usage across video call, voice call and chat/message modes.
- Send the customer a low-balance warning **one minute before the currently funded consultation time is expected to end**. The warning is based on the configured consultation rate and remaining coin balance.
- When the available consultation balance reaches zero, automatically stop the active consultation in every mode: end the video/voice session and disable further chat message sending. Notify both customer and Pandit of the automatic stop.
- Do not allow a client-side timer, reconnect, stale balance or concurrent request to extend a consultation beyond its funded balance. Enforce debits and stop decisions server-side with transactional, idempotent ledger operations.
- Record consultation start/end, mode, applicable rate, coin debits, warning and stop reason in an auditable consultation ledger.
- A customer may recharge and start a new consultation; a recharge does not silently resume or extend a consultation that has already ended.
- Handle low-balance warning delivery failure safely: the zero-balance stop still occurs at the funded boundary.
- On network interruption/reconnect, reconcile the authoritative session and ledger state before allowing continuation; never double-charge for the same interval.

The exact minimum starting balance, coin-to-INR valuation, rate granularity, rounding, warning threshold calculation, refunds/cancellations and Pandit earnings conversion remain configurable/policy decisions and must not be hardcoded until approved. This rule applies to video, voice and chat in Phase 1.


## Phase 1 private consultation communication policy (approved)

All customer–Pandit consultation communication must remain inside the Karma Phal Jyotish website or official mobile applications.

- Provide video, voice/audio and text messaging only through the platform's authenticated consultation experience.
- Do not reveal either party's personal phone number, email address or other direct contact details to the other party through profiles, booking details, call/chat UI, notifications, receipts or support surfaces.
- Do not provide direct phone/email exchange, personal WhatsApp/Telegram handles, external calling links or off-platform contact handoffs as part of a consultation.
- Use platform-mediated session identifiers and in-app notifications. Where a communication provider requires a phone number or email behind the scenes, keep it server-side and never expose it to the other participant.
- Apply server-side authorization so only the customer and assigned Pandit can join/read/send within their consultation; staff access must be permission-controlled and audited.
- Add reasonable safeguards to chat for phone numbers, email addresses, messaging handles and obvious attempts to move the conversation off-platform. Warn the sender and prevent or mask detected contact details where reliable. Do not claim perfect detection: users may try obfuscation, images, spoken details or coded text.
- Do not record or transcribe calls by default. Any future recording/transcription requires a separate explicit policy, lawful basis, notice and consent.
- Provide an in-platform report/block/escalation route for privacy or off-platform solicitation concerns, with moderation and audit workflow.
- This restriction applies to video, audio/voice and messages for all Phase 1 consultations. It does not prevent legitimate platform customer support from contacting a user through the user's separately held account contact details.

The platform must not promise that all spoken or visual contact-sharing can be technically prevented. Phase 1 controls should protect account data, limit exposure, moderate detectable chat attempts and provide reporting/enforcement.
