# INR-Only Payments, Refunds and Finance — Phase 1 Owner Decision

## Approved business direction

Karma Phal Jyotish will use **INR only**. The consultation Coins / prepaid wallet / coin packages / coin balance / coin billing model is rejected and must not be part of the customer product.

- Customers pay the listed price directly in INR for each paid service, product, puja, or consultation.
- Basic Kundli and Short Kundli remain free at launch, as already decided.
- Paid Kundli reports and other paid offerings use explicit INR prices configured by Admin.
- No coin top-ups, coin wallet, coin conversion, coin expiry, coin spending, or coin-based consultation rates.
- All customer-facing prices, orders, receipts, refunds, revenue, Pandit earnings and settlements are INR-denominated.
- Payment gateway choice is internal. Customer does not choose the gateway.
- Cashfree is primary; Razorpay is backup, subject to the existing safe failover/reconciliation rules.

## Same-provider refund rule (approved)

**Every refund must be sent through the same payment provider and original payment lineage that collected that payment.**

Examples:
- Captured through Cashfree → refund through Cashfree against that original Cashfree payment.
- Captured through Razorpay → refund through Razorpay against that original Razorpay payment.

Never route a refund through the other gateway, never create a new payout as a substitute for a gateway refund, and never mark a refund complete merely because a refund request was submitted.

Required controls:
1. Only a conclusively captured payment can be refunded. Reconcile pending/unknown attempts first.
2. A refund references the original payment, provider, provider order/payment IDs, currency and captured amount.
3. Sum of successful plus pending refund reservations cannot exceed the confirmed captured INR amount.
4. Partial and full refunds are supported only within the original captured amount.
5. Use idempotency keys and provider refund IDs; handle duplicate/out-of-order webhooks safely.
6. A provider-accepted refund remains pending until provider confirmation/reconciliation establishes its final status.
7. If the original provider is unavailable, keep the refund pending/reconciliation-required and retry/reconcile that same provider. Do not switch providers.
8. Store amount in integer paise and currency INR; audit actor, reason, approver, provider, original payment reference, refund reference and timestamps.
9. Customer cancellation, no-show, partial consultation, technical failure and service-not-delivered eligibility/amount rules still require owner policy; same-provider routing does not decide refund entitlement.

## Payment routing

- Cashfree primary; Razorpay backup. Customer never sees or selects a gateway.
- A new payment may fail over only after the original attempt is conclusively not paid due to a verified provider-infrastructure outage and the backup is healthy/enabled.
- Customer declines, invalid instruments, insufficient funds, validation errors and customer cancellation do not trigger failover.
- Pending, authorized, timed-out or unknown attempts must be reconciled with their original provider before another attempt is created.
- A successful/captured payment is never retried.
- Both providers unavailable means fail closed.
- A refund always follows the provider of the captured payment, even if the other provider is currently primary.

## Consultation charging model

Consultations are priced and charged in INR, not coins. Admin must configure the INR price and billing basis for each service/mode and optional Pandit override before paid consultation booking can be enabled.

The exact charging basis (fixed booking price, per-minute, or another model), minimum charge, partial-session calculation, cancellation/no-show rules and refund eligibility are **not yet decided**. Do not infer these from the former coin rates or billing worker. Until these are approved and implemented, paid consultation checkout/session billing must remain disabled. Free offerings may remain available independently.

## Pandit finance and settlement

- Customer payment is collected by the platform in INR.
- Consultation revenue and Pandit earnings must be derived from the approved INR service price and completed eligible service, not from coin packages or coin debits.
- Admin continues manual review/approval of Pandit settlements in Phase 1; no automatic split payout is promised.
- Pandit share, platform commission, GST/TDS treatment, cancellation/no-show/technical-failure allocation and settlement cadence/threshold remain owner decisions requiring accounting/legal review.
- Keep gross customer payment, gateway fees, refunds, platform revenue and Pandit payable as distinct auditable INR amounts.
- Never mutate paid settlement history; use separately approved compensating entries for later recovery.

## Existing coin implementation — migration requirement

The current branch contains a coin wallet, top-up checkout, coin packages, coin rates, coin-based booking snapshots, coin billing worker, balance alerts and zero-balance transport enforcement. Those source files, routes, UI, permissions and migrations are **legacy implementation, not approved product behavior**.

Do not deploy or enable the coin implementation. Do not simply delete historical migrations or rewrite an already-applied database history. Before removing it from the application:
1. Audit all coin/wallet references and their dependencies across API, customer portal, Pandit portal, Admin, database migrations, workers, tests and docs.
2. Design a forward-only migration for any database state that may already exist; preserve immutable audit/payment records.
3. Replace coin-based consultation booking and session billing with an INR-priced payment-before-service flow, including captured-payment verification, refunds through the original provider and safe session enforcement.
4. Remove customer wallet/top-up UI and coin package/rate Admin UI, coin endpoints, workers and permissions only after replacement paths and tests are ready.
5. Update Pandit finance to use approved INR revenue/earning calculations; keep amounts policy-pending until owner rules are approved.
6. Add regression tests for provider lineage, same-provider refunds, partial/full refund limits, unknown payment reconciliation, duplicate/out-of-order webhooks, consultation cancellation and settlement immutability.
7. Run migrations and full CI; keep live checkout, refunds, consultation billing and provider failover disabled until sandbox end-to-end verification and explicit production approval.

No production merchant credentials, gateway resources, payments, refunds, hosting, database or deployment are created by this decision.
