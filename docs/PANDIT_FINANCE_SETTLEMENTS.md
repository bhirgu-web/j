# Pandit Finance and Manual Settlement — Phase 1 Specification

## Scope and rollout status

This document defines the Phase 1 finance foundation for Karma Phal Jyotish. It is a design specification, not an indication that payouts, bank transfers, or a live finance ledger are implemented.

Phase 1 settlement model:
- Customer pays the platform.
- Pandit earnings are calculated and tracked internally.
- Admin reviews and approves settlements manually.
- No automatic or instant split payout is promised.
- No payout is sent by the application until a separately approved payout provider and operational process exist.

## Accounting boundaries

Keep these balances and ledgers separate:

1. **Customer coin wallet**
   - INR top-ups create coin credits only after trusted payment capture.
   - Consultation usage creates coin debits.
   - Coin balance is not a cash balance and is not directly redeemable for products or puja materials.

2. **Consultation revenue**
   - Preserve the consultation's rate snapshot and coin debits.
   - Do not infer INR revenue from coins until the owner approves a documented coin valuation/accounting policy.
   - Do not treat the entire coin package sale as revenue attributable to one Pandit; top-ups may be spent across multiple consultations.

3. **Pandit earnings**
   - Create an immutable, auditable earning entry only after a consultation is conclusively completed and eligible for settlement.
   - Each entry must reference the booking, consultation session, rate snapshot, and relevant coin debit/usage records.
   - Pending, disputed, refunded, cancelled, or reconciliation-required sessions must not become payable automatically.
   - Commission, taxes, deductions, reversals, and any Pandit-specific rate share remain configurable business rules and must not be hardcoded.

4. **Settlement ledger**
   - Track settlement batches separately from earnings.
   - Each batch has a unique reference, Pandit, currency INR, amount in paise, covered earning-entry IDs, status, reviewer/approver, timestamps, and sanitized proof/reference metadata.
   - Suggested statuses: draft, pending_review, approved, paid, rejected, reversed.
   - A settlement cannot be marked paid without an authorized admin action and a recorded external payment reference.
   - Repeated approval/payment requests must be idempotent.
   - Never edit or delete paid ledger entries; create compensating reversal entries with an audit reason.

## Required safeguards

- Finance access is RBAC-protected; Pandits see only their own earnings and settlement history.
- Separate permissions for viewing finance, preparing settlements, approving settlements, and recording payment completion.
- Maker-checker: the person who prepares a settlement should not be the sole approver for that same batch.
- Require a reason for rejection, adjustment, reversal, or manual override.
- Record every state transition in the audit log without storing bank credentials or sensitive account data in general logs.
- Never collect bank account credentials, OTPs, card details, or passwords through ordinary email or free-text fields.
- If bank details are needed, design a dedicated restricted data flow with encryption, access logging, retention rules and legal review before collection.
- No automated bank transfer, UPI payout, or third-party payout API in this phase.

## Unresolved owner decisions (do not guess)

Before implementing monetary earning calculations, obtain explicit approval for:
- Coin-to-INR accounting valuation and whether valuation is based on top-up package, actual spend, or another approved method.
- Pandit share / platform commission model, including service-specific or Pandit-specific overrides.
- Treatment of GST/TDS and other applicable taxes, with qualified accounting/legal review.
- Cancellation, no-show, technical failure, partial consultation, dispute and refund allocation rules.
- Settlement cadence, minimum payout threshold, and eligible payment methods.
- Whether earnings are calculated on coin usage, consultation completion, or another event.

Until these decisions are approved, store source facts and operational status only; do not show a misleading INR payable amount.

## Proposed Phase 1 admin workflow

1. Finance operator reviews completed consultation and its immutable usage/rate snapshots.
2. System flags unresolved payment, webhook, billing, or session reconciliation cases and excludes them from settlement.
3. Authorized operator prepares a draft batch from eligible earning entries.
4. A separate authorized approver reviews the batch and approves or rejects it with a reason.
5. After the owner makes the payment outside the application, an authorized finance operator records the payment reference, paid date and amount.
6. System marks the batch paid exactly once and records an immutable audit event.
7. Pandit can view statement lines and settlement status, but cannot edit earnings or settlement records.

## Acceptance criteria for implementation

- No payout calculation uses a hardcoded coin conversion or commission percentage.
- Earnings are traceable to source consultation/session and usage ledger rows.
- Reconciliation-required, disputed, incomplete and reversed cases are excluded from payable totals.
- Draft, approval, paid and reversal transitions are transaction-safe and idempotent.
- Maker-checker permissions are enforced server-side, not only in the UI.
- Pandit access is strictly scoped to the authenticated Pandit.
- All finance mutations have audit events and immutable history.
- Tests cover unauthorized access, cross-Pandit access, duplicate approval/payment, reversal, stale status, and concurrent updates.
- No live payout integration is enabled without separate approval and end-to-end testing.


## Current code foundation (not yet deployed)

The following code-level foundation has been added on `feature/theme-cms-foundation`:

- Migration `0025_pandit_finance_settlements.sql` creates policy-pending earning entries, settlement batches and lines, finance permissions, and a trigger that creates a policy-pending earning source row when a consultation session changes from active to ended.
- INR gross and Pandit amounts remain nullable. The trigger does not calculate or invent any money value.
- Admin API:
  - `GET /api/v1/admin/finance/earnings`
  - `GET /api/v1/admin/finance/settlements`
  - `POST /api/v1/admin/finance/settlements` (draft from eligible earning IDs)
  - `POST /api/v1/admin/finance/settlements/:id/submit`
  - `POST /api/v1/admin/finance/settlements/:id/review`
  - `POST /api/v1/admin/finance/settlements/:id/record-payment`
- Pandit API: `GET /api/v1/pandit/finance`, scoped to the authenticated Pandit profile; unsubmitted drafts are not exposed.
- Admin Finance and Pandit Finance pages have been added.
- Draft creation locks earning rows and prevents duplicate active allocation. Rejected batches release their lines for a later draft. Approval uses a different actor from the preparer. Earnings become settled only when an authorized user records an externally completed payment.
- Submission, review and payment state transitions use database transactions and audit events.

Important limitations:
- No code currently marks entries eligible or assigns monetary amounts; this awaits explicit approval of valuation, Pandit share, commission and tax rules.
- No bank transfer, UPI payout, payout provider or automatic settlement is implemented.
- Latest full CI for commit `1f1fb3acd6d603bcedf219c6c59b23275cf9add5` passed (Run `47610619748`); subsequent documentation-only commit(s) are subject to their own CI.
- This branch is not deployed; PR #1 remains open and unmerged.
- Refund, dispute and post-payment recovery behavior is not implemented. See `docs/PANDIT_FINANCE_REFUND_REVERSAL_DESIGN.md`; owner policy approval is required before implementation.
