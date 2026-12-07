# Pandit Finance and Manual Settlement — Phase 1 Specification

## Approved financial direction

Karma Phal Jyotish is **INR-only**. The owner has rejected the Coins / wallet model. See `docs/INR_ONLY_PAYMENTS_AND_REFUNDS.md` for the canonical payment and refund rules.

- Customer pays the platform directly in INR for each paid service/consultation/product.
- Free Basic Kundli and Short Kundli remain free at launch.
- Cashfree is primary and Razorpay is backup; the customer does not select a gateway.
- A refund must be sent through the same provider and original payment lineage that captured the payment.
- No coin wallet, coin top-ups, coin conversion, coin rates, coin billing or coin-based Pandit earning calculations are approved.
- Phase 1 Pandit settlements remain manually reviewed/approved. No instant split payout or automatic bank transfer is promised.

## Accounting boundaries

1. **Customer payments and refunds**
   - Store INR amounts as integer paise and currency as INR.
   - Preserve original payment, gateway, provider order/payment IDs and captured amount.
   - Refunds must reference the original captured payment and use the same gateway. Pending/unknown payments must be reconciled before refund.
   - Pending plus successful refund reservations cannot exceed the confirmed captured amount.
   - Provider acceptance is not final completion; reconcile provider status before marking refunded.

2. **Consultation revenue**
   - Paid consultation must have an explicit Admin-configured INR price and approved charging basis before checkout is enabled.
   - Preserve the INR price/rate snapshot on the booking/payment.
   - Do not derive INR revenue from legacy coin package or coin debit data.
   - Charging basis (fixed, per-minute or other), minimum charge, partial-session calculation, cancellation/no-show and technical-failure rules remain owner decisions. Do not infer them from legacy coin rates.

3. **Pandit earnings**
   - Create an immutable, auditable earning entry only after a consultation is conclusively completed and eligible for settlement.
   - Each entry must reference the booking, session, captured INR payment and approved INR price snapshot.
   - Pending, disputed, refunded, cancelled or reconciliation-required sessions must not become payable automatically.
   - Pandit share, platform commission, deductions and taxes remain configurable business rules and must not be hardcoded; obtain accounting/legal review for GST/TDS.

4. **Settlement ledger**
   - Track settlement batches separately from earnings.
   - Each batch has a unique reference, Pandit, currency INR, amount in paise, covered earning-entry IDs, status, reviewer/approver, timestamps and sanitized payment reference metadata.
   - Suggested statuses: draft, pending_review, approved, paid, rejected, reversed.
   - A settlement cannot be marked paid without an authorized admin action and recorded external payment reference.
   - Repeated approval/payment requests must be idempotent.
   - Never edit or delete paid ledger entries; use separate compensating reversal/recovery records with an audit reason.

## Required safeguards

- Finance access is RBAC-protected; Pandits see only their own earnings and settlement history.
- Separate permissions for viewing finance, preparing settlements, approving settlements and recording payment completion.
- Maker-checker: the person who prepares a settlement cannot approve that same batch.
- Require a reason for rejection, adjustment, reversal or manual override.
- Record every state transition in the audit log without storing bank credentials or sensitive account data in general logs.
- No automated bank transfer, UPI payout or third-party payout API in Phase 1.

## Owner decisions still required — do not guess

- Consultation charging basis, billing granularity, minimum charge and price overrides by service/mode/Pandit.
- Pandit share / platform commission model.
- GST/TDS and other applicable taxes, with qualified accounting/legal review.
- Customer/Pandit cancellation, no-show, technical failure, partial consultation, dispute and refund allocation rules.
- Settlement cadence, minimum payout threshold and eligible payment methods.
- Refund approval thresholds, role assignments, evidence and dispute window.

Until these decisions are approved, preserve source facts and operational status only; do not show a misleading INR payable amount or enable paid consultation checkout.

## Proposed Phase 1 Admin workflow

1. Finance operator reviews completed consultation and its immutable INR price/payment snapshots.
2. System flags unresolved payment, webhook, refund, billing or session reconciliation cases and excludes them from settlement.
3. Authorized operator prepares a draft batch from eligible earning entries.
4. A separate authorized approver reviews the batch and approves or rejects it with a reason.
5. After payment is made outside the application, an authorized finance operator records the payment reference, paid date and amount.
6. System marks the batch paid exactly once and records an immutable audit event.
7. Pandit can view statement lines and settlement status, but cannot edit earnings or settlement records.

## Existing code foundation and migration status

The current branch contains a finance foundation in migrations `0025` and `0026`, Admin/Pandit Finance APIs and UI, maker-checker settlement workflow, source drill-down and paid-ledger immutability. This foundation is not deployed.

**Important:** Existing consultation booking/session/worker code is still coin-dependent. It is legacy source and must not be enabled or deployed as the approved INR product. A forward-only migration/replacement plan is required; do not rewrite historical migrations or delete immutable financial history. Replace coin-dependent booking/session billing with INR-priced payment-before-service flow and same-provider refunds, then remove obsolete wallet/coin UI, APIs, permissions and workers after regression coverage is ready.

- No code currently calculates eligible INR Pandit earnings; this awaits approved pricing/share/commission/tax rules.
- No bank transfer, UPI payout, payout provider or automatic settlement is implemented.
- No live merchant credentials, production payments/refunds or deployment are configured.
- Latest full CI for the previous code commit `1f1fb3acd6d603bcedf219c6c59b23275cf9add5` passed (Run `47610619748`). Later commits require their own CI.
- PR #1 remains open and unmerged.
- Refund, dispute and post-payment recovery code is not implemented. See `docs/PANDIT_FINANCE_REFUND_REVERSAL_DESIGN.md`.
