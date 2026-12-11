# INR Refund, Dispute and Pandit Settlement Reversal Design — Phase 1

## Approved payment direction

The owner has rejected the Coins / wallet model. Karma Phal Jyotish is INR-only. The canonical policy is `docs/INR_ONLY_PAYMENTS_AND_REFUNDS.md`.

- No coin top-ups, coin wallet, coin refunds, coin clawbacks or coin valuation.
- Refunds must use the same provider and original payment lineage that captured the INR payment: Cashfree-to-Cashfree; Razorpay-to-Razorpay.
- Never refund through the other gateway, even if it is currently the primary provider.
- Pending/unknown captures must be reconciled with the original provider before refund.
- A provider-accepted refund remains pending until provider confirmation/reconciliation.
- Refund amount is capped by the confirmed captured INR amount; pending plus successful refund reservations cannot exceed capture.
- Provider outage does not authorize switching refund providers. Keep the refund pending and reconcile/retry the original provider.

## Refund workflow still requiring implementation

The existing `payments` and `payment_refunds` schema fields are not proof of an operational refund API or provider adapter. Implementation must include:
1. Authenticated, permission-protected refund preparation and approval.
2. Original payment/provider/attempt lineage validation.
3. Idempotent provider-specific refund request.
4. Webhook and reconciliation handling for pending, succeeded, failed and ambiguous outcomes.
5. Partial/full refund amount accounting in paise and INR.
6. Customer-visible refund status and audit trail.
7. Tests for duplicate requests, duplicate/out-of-order webhooks, provider timeouts, partial refunds and captured-amount caps.

No refund is marked complete until the original provider confirms it.

## Customer refund entitlement remains undecided

Same-provider routing is approved, but the business rules deciding *whether* and *how much* to refund still require owner approval:
- customer cancellation and timing;
- Pandit cancellation/no-show;
- customer no-show;
- technical failure, disconnect or service not delivered;
- partial consultation/session and minimum charge;
- duplicate payment;
- evidence, dispute window and escalation;
- who approves each refund amount and any maker-checker thresholds.

Do not invent these rules or automatically refund based only on a booking status.

## Pandit earning adjustment before settlement

- Hold disputed, incomplete or reconciliation-required earning entries.
- Exclude held entries from new settlement drafts.
- If a draft/submitted batch contains an affected entry, prevent approval/payment until the case is resolved; do not silently remove submitted lines.
- The exact financial effect of a customer refund on Pandit earnings, platform commission and taxes remains a separate owner/accounting decision.
- Keep original source facts immutable and record any approved adjustment as a separate audited entry.

## Pandit settlement reversal after payment

A paid settlement batch and its lines remain immutable. Never change its amount, delete lines or flip its status to `reversed` as a shortcut.

A later recovery must:
- create a separate reversal/recovery case linked to the original paid batch and earning entries;
- record reason, evidence, amount, requester, reviewer and status;
- enforce maker-checker;
- distinguish actual external repayment, approved future-settlement offset and write-off;
- mark funds recovered only after the actual recovery is evidenced;
- use append-only compensating records without editing the original paid history.

The recovery method, thresholds, role assignments and tax treatment require owner/accounting approval.

## Mandatory invariants

1. All customer payment/refund amounts are INR integer paise.
2. A refund always uses the original captured payment's provider and payment lineage.
3. No refund exceeds confirmed captured amount.
4. No refund is executed against an unresolved capture.
5. Provider acceptance is not equivalent to completed refund.
6. Duplicate API calls/webhooks cannot create duplicate refunds or adjustments.
7. Refunds do not silently rewrite Pandit earnings or paid settlements.
8. Paid settlement history is immutable; recoveries use separate compensating records.
9. Every manual decision records actor, reason, timestamp, idempotency and audit trail.
10. No automatic Pandit payout is enabled in Phase 1.

## Safe implementation order

1. Approve the remaining customer refund-entitlement and partial-consultation rules.
2. Audit and replace coin-dependent consultation pricing/booking/session billing with an INR-priced flow.
3. Implement same-provider refund API, provider adapters, webhook reconciliation and customer status.
4. Implement Pandit earning holds/adjustments and settlement recovery with maker-checker.
5. Add lifecycle, concurrency, cross-user isolation and immutable-history tests.
6. Run full CI and provider sandbox E2E. Keep live payment/refund execution disabled until explicit production approval.
## Current implementation checkpoint (source only)

- Migration `0031_payment_refund_lineage_and_reservations.sql` adds verified captured-amount storage, immutable original provider-attempt snapshots and a serialized database reservation cap for active/successful refunds.
- Cashfree INR wallet capture verification now records the exact captured amount after server-side validation.
- There is still no refund execution API, provider adapter, refund webhook/reconciliation worker or customer refund-status UI. Razorpay payment/refund is not wired.
- The migration does not approve refund entitlement. Actual refund execution remains disabled until the owner approves cancellation, no-show, partial-session and technical-failure rules and the provider flows pass sandbox tests.


## Owner-approved unused INR wallet balance claims

- Refund of unused INR wallet balance is not automatic. The customer must submit an explicit claim; account closure or inactivity alone does not initiate a refund.
- Admin makes the final case-by-case decision after reviewing the claim and relevant evidence. Record the decision, approved amount, reason, reviewer and timestamp in the audit log. Submission alone does not create an entitlement.
- Any approved amount must remain within verified captured funds less active/successful refund reservations and must use the original captured provider and payment attempt. Cashfree capture means Cashfree refund; Razorpay capture means Razorpay refund.
- No automatic wallet cash-out or automatic refund is approved.
- Consultation charges already consumed/debited are for non-tangible services and are not automatically refundable. Any exceptional request concerning spent consultation charges must be escalated to Super Admin only; ordinary Admin cannot approve it. Super Admin reviews each case individually and may approve, reject or partially approve, recording reason/evidence, approved amount, reviewer and timestamp in the audit trail. This is discretionary exceptional review, not a guaranteed customer entitlement. No negative wallet balance, automatic clawback or automatic refund is permitted. Any approved refund remains capped by verified captured funds and existing reservations, uses the original captured provider/attempt, and requires separate audited Pandit/platform/tax accounting without rewriting immutable historical consultation or settlement records.
- The refund remains pending until confirmed by the original provider and reconciled; provider acceptance alone is not final completion.


## Exceptional approval-to-refund reservation bridge (source only)

- Migration `0033_exceptional_refund_execution_reservation_bridge.sql` adds a unique optional link from `payment_refunds` to a final Super Admin-approved exceptional consultation case.
- The refund row must exactly match the case's approved amount, captured payment, captured attempt, provider, provider order/payment identifiers and capture snapshot.
- An approved case reserves captured funds before execution intent exists. Once linked, the reservation transfers to the refund row; the case and row are not double-counted.
- A failed or otherwise non-active linked refund row continues to reserve its exceptional approval amount, so a failed provider request cannot silently free the same approval for another claim. Retry/reconciliation must use the same immutable refund row and provider idempotency key.
- Case/refund linking is unique and immutable. This migration does not execute a refund, contact Cashfree/Razorpay, or change customer entitlement.
- The migration also updates both reservation guards to exclude a linked case from the case-only aggregate, preventing double counting during later approvals.
- CI is running for the migration commit; migration execution and tests must pass before this foundation is considered validated.


## Super Admin provider execution — source only, gated off

- Added `ExceptionalRefundExecutionService` and Super Admin-only routes:
  - `POST /admin/refund-review-cases/:id/execute`
  - `POST /admin/refund-review-cases/execution/:refundId/reconcile`
- Execution first creates one immutable-lineage `payment_refunds` intent linked to the approved exceptional case. The DB trigger verifies exact approved amount, original captured payment, original captured attempt and original provider IDs.
- The unique case link and stable idempotency key prevent a second refund record for the same approved case.
- Cashfree uses its original order-level refund endpoint and stable merchant refund reference/idempotency key. Razorpay uses its original captured payment ID, integer paise amount and `X-Refund-Idempotency` key. There is no provider-switch fallback.
- Provider timeouts, unreadable responses and non-2xx responses become `needs_reconciliation`; the UI does not offer another execute action when an intent already exists. Reconciliation always targets the original provider.
- Customer claim history and Super Admin queue now display the provider refund state. Provider acceptance is explicitly not presented as completed customer settlement.
- `KPFJ_REFUND_EXECUTION_ENABLED` is false by default and must be explicitly set to true before either execute or reconcile route can call a provider. No live credentials have been configured and no provider request has been sent.
- The Super Admin UI requires a confirmation before sending the provider request.
- Automated tests verify that execute and reconcile make no database/provider calls while the feature gate is off.
- Remaining before any production enablement: sandbox tests against both providers, Razorpay ambiguous-request lookup/retry handling, signed provider refund webhook processing, periodic reconciliation, lifecycle/concurrency tests, customer-visible final settlement proof, and accounting treatment for Pandit/platform/tax. No Pandit earnings or settlement ledger is changed by this service.


- Separate live-money gate: `KPFJ_REFUND_LIVE_ENABLED` must also be explicitly true if Cashfree is configured for production or Razorpay uses a live key. The sample environment leaves both execution and live gates false.
- Provider API contracts were checked against the current Cashfree refund create/fetch endpoints and Razorpay payment-refund/idempotency documentation. Razorpay reconciliation of a response-lost request performs a read-only lookup against refunds for the original payment and matches the immutable internal refund reference; it does not issue a second create request.


- Added a Razorpay refund webhook endpoint at `POST /api/v1/webhooks/razorpay-refunds`. It verifies the HMAC signature over the raw body with the dedicated `RAZORPAY_WEBHOOK_SECRET`, deduplicates provider event IDs, validates original captured payment ID/currency/exact paise amount and applies monotonic status updates for `refund.created`, `refund.processed` and `refund.failed`.
- Cashfree refund webhooks are not yet wired; Cashfree refunds currently use authenticated provider fetch reconciliation. Do not configure or enable Cashfree refund webhooks until its exact event payload contract is verified and tested.


- Added Cashfree refund status webhook at `POST /api/v1/webhooks/cashfree-refunds`. It verifies `x-webhook-signature` against the exact raw body and `x-webhook-timestamp` using the dedicated `CASHFREE_WEBHOOK_SECRET`; processes `REFUND_STATUS_WEBHOOK`; deduplicates deliveries; and checks merchant refund reference, original Cashfree order/payment IDs, INR currency and exact paise amount before monotonic status updates.
- Cashfree webhook event IDs use the provider idempotency header when supplied, otherwise a SHA-256 hash of the exact raw body. Status changes with distinct payloads are processed as separate events; exact repeated payloads are idempotent.
- Cashfree sandbox/live webhook secret must match the environment receiving the event. No webhook URL or credentials have been configured in a merchant account and no sandbox callback has been received yet.
