# INR Wallet and Consultation Billing — Phase 1 Approved Design

## Owner-approved product decision

Karma Phal Jyotish will use an **INR Wallet**, not Coins.
- Customer adds money by selecting an Admin-configured INR recharge package and paying through platform checkout.
- Cashfree is primary and Razorpay backup; customer does not choose the gateway.
- Wallet credit is posted only after backend verification of a successful exact-amount INR capture with the original provider.
- Customer sees wallet balance, recharge amount, consultation prices, debits and refunds in INR.
- Wallet ledger uses integer paise, INR currency, immutable references and idempotency keys. No floating-point money arithmetic.
- No coins, coin balances, coin packages, conversion or coin-denominated consultation rates.

## Recharge lifecycle

1. Customer selects an active INR recharge package configured by Admin.
2. API creates an idempotent recharge order and routes it to Cashfree or, only under approved safe failover rules, Razorpay.
3. Provider payment is verified server-to-server against the original order/payment, exact amount and INR currency.
4. One successful capture credits the wallet exactly once. Duplicate/out-of-order webhooks and reconciliation retries cannot duplicate credit.
5. Pending, timed-out or ambiguous attempts remain unresolved and must be reconciled with the original provider before another attempt.
6. Customer can view recharge history and ledger transactions. Admin access is permissioned and audited.

## Wallet ledger and invariants

- Use an append-only auditable ledger; do not overwrite the balance as source of truth.
- Credit entries reference one verified captured recharge/payment.
- Debit entries reference a booking/session and immutable pricing snapshot.
- Refund, reversal and adjustment entries are compensating entries; never edit/delete historical entries.
- Every entry records customer, direction, integer paise amount, INR currency, source type/id, idempotency key, actor/reason and timestamps.
- Serialize concurrent debits and enforce available balance >= 0 in the same database transaction as each debit.
- Never trust client-provided balance, rate or elapsed time; prevent cross-customer wallet access/debits.

## Consultation pricing and collection

Admin configures one of two methods per service/mode, with optional Pandit override. Booking and session store an immutable method/price/duration/currency/policy snapshot.

### Per-minute INR method

- Customer recharges the INR Wallet before starting.
- Backend deducts the snapshotted INR-per-minute rate for each completed billable minute.
- Each debit is atomic and idempotent using a unique session + billable-minute key.
- If the wallet cannot cover the next full minute, stop before an unfunded minute; never allow a negative balance.
- Low-balance warning and minimum starting balance require owner-approved thresholds.

### Fixed-price, fixed-duration method

- Customer sees the fixed INR price and exact duration before confirming.
- Fixed amount is deducted from the INR Wallet before consultation starts; insufficient balance blocks start.
- Session ends when the snapshotted duration expires.
- Any extension requires a separately authorized debit and immutable price/duration snapshot.

## Refund and provider lineage

- Gateway refund always uses the same provider and original captured payment lineage that funded the recharge: Cashfree-to-Cashfree; Razorpay-to-Razorpay.
- Never switch provider even if primary/backup routing changes.
- Reconcile pending/unknown captures with original provider before refund.
- Refund requests are idempotent, reference the original provider payment and cannot exceed confirmed capture after successful and pending refund reservations.
- Provider acceptance is not completion; wait for confirmation/reconciliation.
- Unused-wallet cash-out/refund entitlement and whether consultation debits are refunded to wallet or original payment remain owner policy decisions. Do not promise automatic cash-out.

## Payment failover

- Fail over only after original attempt is conclusively not paid due to verified provider infrastructure outage and backup is healthy.
- Declines, invalid instruments, insufficient funds, validation errors and customer cancellation do not trigger failover.
- Pending/authorized/timed-out/unknown attempts must be reconciled with original provider before retry.
- Never retry a captured payment; if both providers are unavailable, fail closed.

## Security and operational controls

- Customers can read only their own wallet, recharge orders and ledger.
- Admin adjustments/refunds require explicit permission, reason, audit event and maker-checker where configured.
- No browser/mobile direct database writes; no negative balance, duplicate credit/debit or unreferenced adjustment.
- Keep live checkout, wallet credit, refunds and consultation billing disabled until sandbox E2E, reconciliation, concurrency, duplicate-event, disconnect and transport tests pass and production approval is explicit.

## Owner decisions still required

Do not guess or hardcode:
- Recharge package amounts/prices, min/max recharge and custom amount availability.
- Minimum wallet balance to start each per-minute mode; low-balance warning threshold/timing.
- Minute boundary, grace period, rounding and minimum charge.
- Recharge during an active consultation and its effect on a running session.
- Disconnect/reconnect, early disconnect and billable-time pause rules.
- Fixed-duration extension pricing and unused-time refund.
- Cancellation, no-show, technical failure, partial-session and dispute refund entitlements.
- Whether unused wallet funds are refundable and cash-out/approval limits.
- Pandit share, platform commission, GST/TDS, settlement cadence and minimum threshold.

## Existing implementation replacement plan

The current branch contains a legacy coin wallet and consultation billing implementation. It is not the approved INR Wallet product.
1. Audit dependencies across API, customer/Pandit/Admin portals, migrations, workers, permissions, tests and docs.
2. Add forward-only schema for INR wallet ledger, recharge packages/orders, provider capture references, immutable INR booking/session snapshots and refund/reconciliation references. Preserve old migrations and historical coin records.
3. Replace coin recharge credit with verified INR wallet credit; implement wallet APIs and customer recharge/history UI.
4. Replace coin booking/session snapshots with INR method/price/duration snapshots.
5. Replace coin minute worker with atomic integer-paise debits; adapt warnings and zero-balance media/chat enforcement.
6. Replace Admin coin package/rate screens and permissions with INR recharge package and consultation pricing configuration.
7. Update Pandit Finance to reference verified INR payments and eligible consultation charges. Do not calculate Pandit payable until share/commission/tax rules are approved.
8. Remove coin UI/routes/permissions/workers only after replacement and regression tests are complete. Never rewrite historical migrations or financial records.
9. Test provider lineage, capture verification, duplicate/out-of-order webhooks, unknown-payment reconciliation, wallet concurrency, no-negative-balance, duplicate minute ticks, fixed-duration expiry, disconnects, refunds and settlement immutability.
10. Run full CI and sandbox E2E. Keep live checkout/refunds/session billing/failover disabled until explicit production approval.

## Current status

This is an approved design and implementation plan, not a claim that INR Wallet is implemented. No production database, merchant credentials, provider resources, live recharge, refund or deployment is configured.