# Super Admin Exceptional Consultation Refund Review

## Owner-approved policy

Consultation charges already consumed/debited are charges for a non-tangible service. They are not automatically refundable and are not eligible for an ordinary Admin refund decision.

A customer concern may be escalated for exceptional review. Only Super Admin may approve, reject or partially approve it case by case. Each final decision must include the reviewer, timestamp, reason and evidence reference in the audit trail. This is discretionary review, not a guaranteed customer entitlement.

Unused wallet balance remains a separate customer-initiated claim workflow; its approval belongs to Admin under the previously approved policy. Do not mix unused wallet claims with consumed consultation-charge exceptions.

## Implemented database foundation

Migration `0032_super_admin_exceptional_consultation_refunds.sql` adds `exceptional_consultation_refund_cases` with:
- Customer, verified captured wallet-top-up payment, exact captured provider-attempt reference and consultation debit references.
- Requested and approved amounts in integer paise.
- Customer reason, evidence reference and explicit evidence describing the relationship between the recharge and the consultation debit.
- Submitted / in-review / approved / partially-approved / rejected states.
- Immutable source/evidence fields after submission.
- Database enforcement that the requested amount cannot exceed the aggregate consultation debits for the selected booking; final decisions reference a user assigned the `super_admin` role, cannot exceed unreserved capture or prior approved exceptions, and become immutable once finalized.
- Database checks for decision amount, reviewer, timestamp and reason.

## Critical execution boundary

This migration is a review record only. It does not call Cashfree or Razorpay, credit/debit the wallet, post a refund ledger entry, or change a consultation booking/session. A Super Admin approval is not proof that a gateway refund has been submitted or completed.

Before any execution implementation:
1. Verify the captured payment and exact captured provider attempt again; the case stores the provider, order ID, payment ID and capture amount snapshot.
2. Resolve the funding allocation evidence. Wallet balances are pooled; a recharge payment is not automatically attributable to a particular consultation debit. The case therefore requires explicit evidence and does not infer allocation.
3. Enforce the original captured provider only (Cashfree capture -> Cashfree refund; Razorpay capture -> Razorpay refund).
4. Reserve against verified captured amount and all active/successful refund reservations.
5. Use idempotency and provider refund IDs; reconcile pending/unknown provider outcomes.
6. Post separate compensating financial entries without rewriting immutable wallet, consultation or settlement history.
7. Do not execute an approval until provider adapters, reconciliation, accounting treatment and sandbox tests are implemented and explicitly enabled.

## Not yet implemented

- Customer claim submission form and customer claim history are implemented in the wallet page, backed by customer-authenticated API routes.
- Admin claim queue and escalation API/UI are implemented; Admin can move a submitted claim into the Super Admin queue but cannot approve/reject it.
- Super Admin API queue/decision endpoints and dedicated review page are implemented in source.
- Gateway refund execution adapters and reconciliation.
- Pandit/platform/tax accounting treatment for an approved spent-consultation exception.
- End-to-end tests and production migration.

No production database migration, provider call or deployment is performed by this change. The latest combined customer/Admin/Super Admin source changes require CI validation.
