# INR-Only Payments, Refunds and Finance — Phase 1 Owner Decision

## Approved business direction

Karma Phal Jyotish will use **INR only**. The consultation Coins / prepaid wallet / coin packages / coin balance / coin billing model is rejected and must not be part of the customer product.

- Customers pay the listed price directly in INR for each paid service, product, puja, or consultation.
- Basic Kundli and Short Kundli remain free at launch.
- Paid Kundli reports and other paid offerings use explicit INR prices configured by Admin.
- No coin top-ups, coin wallet, coin conversion, coin expiry, coin spending, or coin-based consultation rates.
- All customer-facing prices, orders, receipts, refunds, revenue, Pandit earnings and settlements are INR-denominated.
- Payment gateway choice is internal. Customer does not choose the gateway.
- Cashfree is primary; Razorpay is backup, subject to safe failover/reconciliation rules.

## Consultation pricing — two approved methods

The owner has approved **both** consultation pricing methods. Admin can configure the available method and INR price for each consultation service, mode and (if required) Pandit:

1. **Per-minute method:** consultation is priced in INR per minute. The charge is based on the actual billable consultation duration under an explicitly configured billing rule.
2. **Fixed-price, fixed-duration method:** customer pays one fixed INR amount for one explicitly stated fixed duration (for example, a configured 20-minute appointment). The duration and price are shown before payment/booking.

These are two separate pricing products. The customer must see the price, method and included/chargeable duration before confirming. Store an immutable price/method/duration snapshot with the booking and payment.

**Not yet decided — do not assume:** whether per-minute is prepaid in time blocks or charged after each elapsed minute; rounding/grace rules; minimum charge; extension/top-up process; what happens when fixed-duration time ends; whether unused fixed time is refundable; early Pandit/customer disconnect treatment; no-show/cancellation; technical failure; partial-session refund; and whether a fixed session can be extended at the same or a new price. Keep these as explicit Admin policy settings / owner decisions. Do not reuse coin billing rates or enable paid consultation until the approved INR collection and session-enforcement flow is implemented and tested.

## Same-provider refund rule (approved)

**Every refund must be sent through the same payment provider and original payment lineage that collected that payment.**

- Cashfree capture → Cashfree refund against that original Cashfree payment.
- Razorpay capture → Razorpay refund against that original Razorpay payment.

Never route a refund through the other gateway or mark it complete merely because a request was submitted.

Required controls:
1. Only a conclusively captured payment can be refunded; reconcile pending/unknown attempts first.
2. Refund references original payment, provider, provider order/payment IDs, currency and captured amount.
3. Successful plus pending refund reservations cannot exceed confirmed captured INR amount.
4. Partial/full refunds are limited to original captured amount.
5. Use idempotency keys/provider refund IDs; handle duplicate and out-of-order webhooks safely.
6. Provider-accepted refund remains pending until provider confirmation/reconciliation.
7. If original provider is unavailable, keep refund pending/reconciliation-required and retry/reconcile that same provider; never switch.
8. Store integer paise, INR, actor, reason, approver, provider, original payment/refund references and timestamps.
9. Refund entitlement/amount depends on approved cancellation, no-show, partial-session and technical-failure policies; same-provider routing does not decide eligibility.

## Payment routing

- Cashfree primary; Razorpay backup. Customer never chooses gateway.
- A new payment may fail over only after original attempt is conclusively not paid due to verified provider-infrastructure outage and backup is healthy/enabled.
- Customer declines, invalid instruments, insufficient funds, validation errors and customer cancellation do not trigger failover.
- Pending, authorized, timed-out or unknown attempts must be reconciled with original provider before another attempt.
- A successful/captured payment is never retried.
- Both providers unavailable means fail closed.
- Refund always follows provider of captured payment, even if the other provider is currently primary.

## Pandit finance and settlement

- Customer payment is collected by platform in INR.
- Consultation revenue and Pandit earnings derive from approved INR price/method and completed eligible service, never coin packages/debits.
- Admin manually reviews/approves Pandit settlements in Phase 1; no automatic split payout is promised.
- Pandit share, platform commission, GST/TDS, refund allocation and settlement cadence/threshold require owner/accounting/legal decisions.
- Keep gross payment, gateway fees, refunds, platform revenue and Pandit payable as distinct auditable INR amounts.
- Paid settlement history remains immutable; later recovery uses separate compensating entries.

## Existing coin implementation — migration requirement

The current branch contains coin wallet, top-up checkout, coin packages/rates, coin-based booking snapshots, coin billing worker, balance alerts and zero-balance transport enforcement. These are legacy implementation, not approved product behavior. Do not deploy or enable them.

Do not delete or rewrite historical migrations. Before removal:
1. Audit coin/wallet dependencies across API, customer/Pandit/Admin portals, DB migrations, workers, tests and docs.
2. Design forward-only migrations preserving immutable financial/audit history.
3. Replace coin-based booking/session billing with the two INR consultation methods, captured-payment verification, same-provider refunds and safe session enforcement.
4. Remove wallet/top-up UI, coin package/rate UI, coin endpoints, workers and permissions only after replacements/tests are ready.
5. Update Pandit finance to approved INR revenue/earning calculations; keep amounts policy-pending until commission/tax/share rules are approved.
6. Test provider lineage, refund limits, unknown-payment reconciliation, duplicate/out-of-order webhooks, session timing, disconnects, cancellations and settlement immutability.
7. Run migrations/full CI; keep live checkout/refunds/session billing/failover disabled until sandbox E2E and explicit production approval.

No production merchant credentials, gateway resources, payments, refunds, hosting, database or deployment are created by this decision.
