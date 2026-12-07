# Pandit Finance and Manual Settlement — Phase 1 Specification

## Approved financial direction

Karma Phal Jyotish is INR-only and uses an **INR Wallet**. Customers recharge through a verified payment gateway; consultation debits and finance records are denominated in INR (integer paise internally). The Coins model is rejected. See `docs/INR_ONLY_PAYMENTS_AND_REFUNDS.md` and `docs/INR_WALLET_AND_CONSULTATION_BILLING.md` for canonical rules.

- Customer recharges INR Wallet through platform checkout; wallet credit occurs only after server-side provider verification and is idempotent.
- Consultation usage is paid from the wallet: per-minute sessions debit INR for each completed billable minute; fixed-price/fixed-duration sessions debit the fixed INR amount before starting.
- Basic Kundli and Short Kundli remain free at launch.
- Cashfree primary, Razorpay backup; customer does not choose gateway.
- Gateway refunds always use the original captured payment provider and payment lineage.
- No coins, coin conversion, coin rates, coin billing or coin-based Pandit earning calculations.
- Pandit settlements are manually reviewed/approved in Phase 1; no instant split payout or automatic bank transfer.

## Consultation pricing

Two INR consultation methods are approved:
1. **Per-minute:** customer recharges INR Wallet first; the server deducts the configured INR rate for each completed billable minute.
2. **Fixed-price/fixed-duration:** the fixed INR amount is deducted from the wallet before the session starts; the session ends at the configured duration.

Admin configures price and method per service/mode and optional Pandit override. Booking/payment/session stores an immutable snapshot. Never allow a negative wallet balance. Do not enable paid consultation until verified recharge, atomic ledger debits and session enforcement are implemented and tested.

Still undecided: recharge package denominations/minimum/maximum, minimum starting wallet balance, low-balance warning threshold/timing, minute rounding/grace/minimum, recharge during an active session, extension, early disconnect, unused fixed-duration refund, cancellation/no-show, technical failure and partial-session refund rules. Do not infer these or reuse legacy coin billing units.

## Accounting boundaries

1. **Customer payments/refunds**
   - Store INR integer paise.
   - Preserve original payment/provider/order/payment IDs and captured amount.
   - Refund through original provider only; reconcile pending/unknown capture first.
   - Pending plus successful refund reservations cannot exceed confirmed capture.
   - Provider acceptance is not final completion; reconcile before marking refunded.

2. **Consultation revenue**
   - Paid consultation requires Admin-configured INR method/price and immutable booking/payment snapshot.
   - Derive revenue from verified INR wallet debits linked to captured INR recharge/payment lineage and approved consultation price snapshots; never derive revenue from legacy coin packages/debits.
   - Only completed, eligible services enter earning calculations under approved policy.

3. **Pandit earnings**
   - Immutable auditable earning entry references booking, session, captured INR payment and approved price snapshot.
   - Pending, disputed, refunded, cancelled or reconciliation-required sessions are not automatically payable.
   - Pandit share, commission, deductions and taxes require explicit business/accounting decisions; no hardcoding.

4. **Settlement ledger**
   - Separate settlement batches with unique reference, Pandit, INR amount in paise, earning IDs, status, reviewer/approver, timestamps and sanitized payment reference.
   - Maker-checker enforced; repeated transitions idempotent.
   - Paid batch/lines immutable; later recovery uses separate compensating records.
   - Mark paid only after external payment is made and reference recorded by authorized operator.

## Required safeguards

- RBAC-protected finance; Pandits see only their own statements.
- Separate view/prepare/approve/record-payment permissions.
- Maker-checker; reasons and audit events for rejection/adjustment/reversal.
- No sensitive bank credentials in logs/email.
- No automated payout integration in Phase 1.

## Owner decisions still required

- Per-minute collection mechanics, rounding/grace/minimum and fixed-duration end/extension policy.
- Pandit share / platform commission.
- GST/TDS and other taxes, with qualified accounting/legal review.
- Customer/Pandit cancellation, no-show, technical failure, early disconnect, partial consultation, dispute and refund allocation.
- Settlement cadence, minimum payout threshold, payment method and refund approval thresholds.

Until decisions are approved, do not show a misleading INR payable amount or enable paid consultation checkout.

## Existing code and rollout status

Migrations `0025` and `0026` plus Admin/Pandit Finance APIs/UI, maker-checker, source drill-down and paid-ledger immutability exist on the feature branch. They are not deployed. Existing consultation booking/session/worker code remains coin-dependent legacy source and must not be enabled as the INR product. Replace coin balances and coin ledger entries with a forward-only INR wallet ledger; do not rewrite historical coin financial records.

A forward-only migration/replacement plan is required. Preserve historical migration/audit records; replace coin-dependent booking/session billing with INR-priced payment-before-service flow and same-provider refunds; then remove obsolete wallet/coin UI, APIs, permissions and workers after tests.

No INR earning calculation is active until pricing/share/commission/tax rules are approved. No bank transfer, UPI payout, payout provider, live merchant credentials, production payment/refund or deployment is configured. PR #1 remains open/unmerged. Refund/dispute/recovery code is not implemented; see `docs/PANDIT_FINANCE_REFUND_REVERSAL_DESIGN.md`.
