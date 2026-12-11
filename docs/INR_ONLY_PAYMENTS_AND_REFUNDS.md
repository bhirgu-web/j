# INR-Only Payments, Refunds and Finance — Phase 1 Owner Decision

## Approved business direction

Karma Phal Jyotish will use **INR only**. The Coins model is rejected. The approved model is an **INR Wallet**: customers recharge with INR through the platform payment gateway, then eligible consultation charges are deducted from that INR balance. There are no coins or coin-denominated balances.

- Customers recharge an INR Wallet using Admin-configured INR top-up packages; wallet credit occurs only after server-side provider verification.
- Consultation charges are deducted from the INR Wallet by server-authoritative billing. Balance and ledger are INR-denominated; ledger amounts are integer paise.
- Other paid services/products/pujas may use direct INR checkout or an explicitly configured wallet debit. Basic Kundli and Short Kundli remain free at launch.
- Paid Kundli reports and other paid offerings use explicit INR prices configured by Admin.
- No coins, coin packages, coin conversion, coin expiry or coin-denominated consultation rates.
- All customer-facing prices, orders, receipts, refunds, revenue, Pandit earnings and settlements are INR-denominated.
- Payment gateway choice is internal. Customer does not choose the gateway.
- Cashfree is primary; Razorpay is backup, subject to safe failover/reconciliation rules.

## Consultation pricing — two approved methods

The owner has approved **both** consultation pricing methods. Admin can configure the available method and INR price for each consultation service, mode and (if required) Pandit:

1. **Per-minute method:** consultation is priced in INR per minute. The charge is based on the actual billable consultation duration under an explicitly configured billing rule.
2. **Fixed-price, fixed-duration method:** customer pays one fixed INR amount for one explicitly stated fixed duration (for example, a configured 20-minute appointment). The duration and price are shown before payment/booking.

These are two separate pricing products. The customer must see the price, method and included/chargeable duration before confirming. Store an immutable price/method/duration snapshot with the booking and payment.

**Approved collection mechanics:** for per-minute consultation, the customer first recharges the INR Wallet; the server deducts the configured INR-per-minute amount for each completed billable minute. For fixed-price/fixed-duration consultation, the configured fixed INR amount is deducted from the wallet before the consultation starts; the session ends when its fixed duration expires. Never allow a negative wallet balance. Block session start when the wallet cannot cover the required initial charge, and stop safely when it cannot cover the next full per-minute debit.

**Not yet decided — do not assume:** recharge package denominations/minimum/maximum; minimum starting wallet balance; low-balance warning threshold/timing; minute rounding/grace/minimum charge; recharge during an active session; extension/top-up during an active session; early disconnect treatment; unused fixed-time refund; no-show/cancellation; technical failure; and partial-session refund. Do not enable paid consultation until the INR Wallet ledger, verified recharge flow, billing worker, session enforcement and refund paths are implemented and tested.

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

The current branch contains a legacy coin wallet, INR recharge checkout that credits coins, coin packages/rates, coin-based booking snapshots, coin billing worker, balance alerts and zero-balance transport enforcement. Recharge/payment lineage components may inform the replacement, but coin credit/debit and coin pricing are not approved. Do not deploy or enable the legacy coin implementation.

Do not delete or rewrite historical migrations. Before removal:
1. Audit coin/wallet dependencies across API, customer/Pandit/Admin portals, DB migrations, workers, tests and docs.
2. Design forward-only migrations preserving immutable financial/audit history; introduce a rupee-denominated wallet ledger and recharge package records without rewriting historical coin entries.
3. Replace coin-based booking/session billing with the INR Wallet, two INR consultation methods, verified recharge credit, atomic paise debits, captured-payment verification, same-provider refunds and safe session enforcement.
4. Replace legacy coin wallet/top-up UI and APIs with INR Wallet/recharge UI and APIs; remove coin package/rate UI, coin endpoints, workers and permissions only after replacements/tests are ready.
5. Update Pandit finance to approved INR revenue/earning calculations; keep amounts policy-pending until commission/tax/share rules are approved.
6. Test provider lineage, refund limits, unknown-payment reconciliation, duplicate/out-of-order webhooks, session timing, disconnects, cancellations and settlement immutability.
7. Run migrations/full CI; keep live checkout/refunds/session billing/failover disabled until sandbox E2E and explicit production approval.

No production merchant credentials, gateway resources, payments, refunds, hosting, database or deployment are created by this decision.
