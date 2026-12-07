# Pandit Finance and Manual Settlement — Phase 1 Specification

## Approved financial direction

Karma Phal Jyotish is INR-only. The Coins / wallet model is rejected. See `docs/INR_ONLY_PAYMENTS_AND_REFUNDS.md` for canonical payment, consultation pricing and same-provider refund rules.

- Customer pays platform directly in INR for every paid service/consultation/product.
- Basic Kundli and Short Kundli remain free at launch.
- Cashfree primary, Razorpay backup; customer does not choose gateway.
- Refund always uses same provider and original payment lineage.
- No coin wallet, top-ups, conversion, coin rates, coin billing or coin-based Pandit earning calculations.
- Pandit settlements are manually reviewed/approved in Phase 1; no instant split payout or automatic bank transfer.

## Consultation pricing

Two INR consultation methods are approved:
1. Per-minute INR pricing, based on actual billable consultation duration under a configured rule.
2. One fixed INR price for one fixed, explicitly displayed duration.

Admin configures price and method per service/mode and optional Pandit override. Booking/payment stores an immutable snapshot. Do not enable paid consultation until the payment and session enforcement implementation is ready.

Still undecided: per-minute collection timing (prepaid blocks vs postpaid elapsed billing), rounding/grace/minimum, extension, fixed-duration end behavior, unused time, early disconnect, cancellation/no-show, technical failure and partial-session refund rules. Do not infer these or reuse legacy coin billing units.

## Accounting boundaries

1. **Customer payments/refunds**
   - Store INR integer paise.
   - Preserve original payment/provider/order/payment IDs and captured amount.
   - Refund through original provider only; reconcile pending/unknown capture first.
   - Pending plus successful refund reservations cannot exceed confirmed capture.
   - Provider acceptance is not final completion; reconcile before marking refunded.

2. **Consultation revenue**
   - Paid consultation requires Admin-configured INR method/price and immutable booking/payment snapshot.
   - Never derive revenue from legacy coin packages/debits.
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

Migrations `0025` and `0026` plus Admin/Pandit Finance APIs/UI, maker-checker, source drill-down and paid-ledger immutability exist on the feature branch. They are not deployed. Existing consultation booking/session/worker code remains coin-dependent legacy source and must not be enabled as the INR product.

A forward-only migration/replacement plan is required. Preserve historical migration/audit records; replace coin-dependent booking/session billing with INR-priced payment-before-service flow and same-provider refunds; then remove obsolete wallet/coin UI, APIs, permissions and workers after tests.

No INR earning calculation is active until pricing/share/commission/tax rules are approved. No bank transfer, UPI payout, payout provider, live merchant credentials, production payment/refund or deployment is configured. PR #1 remains open/unmerged. Refund/dispute/recovery code is not implemented; see `docs/PANDIT_FINANCE_REFUND_REVERSAL_DESIGN.md`.
