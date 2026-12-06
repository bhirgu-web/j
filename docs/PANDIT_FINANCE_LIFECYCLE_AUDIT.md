# Pandit Finance Lifecycle Audit — Phase 1

Audit target: `feature/theme-cms-foundation` at `ba5ca4b241e6f1b27721ec41684758d6580c9bc3` (the branch head at audit start).

This is a source-code audit only. It does not establish live deployment, live payment, or production payout readiness.

## Lifecycle trace

1. **Consultation start and billing**
   - A consultation session starts only for an accepted booking, active Pandit, supported `per_minute` rate snapshot, and sufficient minimum wallet balance.
   - The billing worker debits coins against elapsed minute boundaries with idempotency keys.
   - When the wallet cannot fund the next full unit, or reaches zero, the session and booking are ended in the same transaction and a durable `balance_exhausted` outbox event is created.
   - A session moved to `reconciliation_required` for an unsupported billing unit is not treated as a completed session.

2. **Earning source**
   - Migration `0025_pandit_finance_settlements.sql` creates a `policy_pending` earning source row when a session transitions from `active` to `ended`.
   - It does not assign INR amounts, commission, tax, or Pandit share. This correctly avoids inventing a financial policy.
   - The trigger uses `ON CONFLICT (consultation_session_id) DO NOTHING`, preventing duplicate source rows for a session.

3. **Settlement draft**
   - Draft creation validates UUIDs and unique earning IDs, locks all selected earning rows, and requires every row to be eligible, valued, positive, and owned by the same Pandit.
   - Settlement lines are inserted in the same transaction. A partial unique index prevents one earning entry from being actively allocated to multiple batches.
   - Rejected batches release their lines; the earning rows remain eligible for a later draft.

4. **Review and payment record**
   - Only the preparer can submit their draft.
   - Approval/rejection requires a different actor from the preparer and a reason.
   - Approval rechecks that every line still references an eligible earning with the same amount.
   - Payment recording requires an approved batch, a different actor from the preparer, and an external payment reference. It marks all included earning rows settled and the batch paid atomically.
   - The application records an externally completed payment; it does not initiate a bank transfer or UPI payout.

5. **Pandit visibility and access**
   - Pandit finance queries first resolve the authenticated user's Pandit profile and scope both earnings and batches to that profile.
   - Draft batches are excluded from the Pandit's settlement list.
   - Admin routes are guarded by separate finance read, prepare, approve, and record-payment permissions.

## Audit result

| Area | Result | Notes |
|---|---|---|
| No invented INR valuation | PASS | Amounts remain nullable until owner policy is approved |
| Session-to-source trace | PARTIAL | Earning row references booking and session; admin list does not yet expose the rate snapshot and coin debit evidence as a review drill-down |
| Draft allocation safety | PASS at service/index level | Row locks and active-line unique index prevent ordinary duplicate allocation |
| Maker-checker approval | PASS at service level | Preparer cannot approve their own batch |
| Payment recording | PASS at service level | Requires approved status and external reference; no transfer is executed |
| Pandit data isolation | PASS at query level | Queries scope by authenticated Pandit profile |
| Reversal workflow | NOT IMPLEMENTED | No compensating earning/settlement reversal API or complete reversal audit workflow |
| Paid-record immutability | PARTIAL | No edit/delete API is exposed, but the schema does not yet enforce immutability against direct application-database updates/deletes |
| End-to-end lifecycle regression | PARTIAL | Existing tests cover scope, maker-checker and validation; full create→submit→approve/reject→record-payment, concurrency, stale-state and reversal lifecycle tests remain incomplete |
| Runtime / production verification | NOT VERIFIED | CI for the audited head was still running; no deployment or live payout verification |

## Next engineering tasks

1. Add database-level protections so paid settlement batches and their lines cannot be edited or deleted, and settled earning source facts/amounts cannot be silently rewritten. Preserve the legitimate one-way eligible→settled transition used by payment recording.
2. Add an Admin earning detail/drill-down that shows the booking/session, rate snapshot, relevant coin debit ledger rows, session stop reason and reconciliation state without calculating INR payable values.
3. Add integration-style service tests for the complete settlement lifecycle, rejection/re-draft, duplicate payment, stale eligibility, concurrent allocation and cross-Pandit isolation.
4. Design a compensating reversal workflow only after its accounting semantics and authorization policy are approved. Never turn the existing `reversed` enum into an ad-hoc status toggle.
5. Re-audit migration order and run the full CI suite before considering merge. PR #1 remains open and unmerged; no deployment is authorized by this audit.

## Owner decisions still required

Before an earning can become payable, the owner must approve coin-to-INR accounting valuation, Pandit share/platform commission, applicable tax treatment with qualified advice, and cancellation/no-show/technical failure/partial-session/refund/dispute treatment. Settlement cadence, minimum threshold and payment method also remain open. These are business/accounting decisions, not defaults for engineering to invent.


## Follow-up hardening committed

After the source audit, migration `0026_pandit_finance_ledger_immutability.sql` was added on this branch:

- Paid settlement batches cannot be updated or deleted.
- Settlement lines cannot be inserted, moved, updated or deleted when attached to a paid batch.
- Earning ledger rows cannot be deleted; settled/reversed earning rows cannot be updated.
- The normal eligible→settled transition during authorized payment recording remains allowed.
- A future reversal must use compensating records rather than mutating paid history.

This migration is committed but **not yet CI-verified**. The Admin earning drill-down, complete lifecycle regression tests, and compensating reversal design remain follow-up work.

## Admin source drill-down added

The Admin API now exposes `GET /api/v1/admin/finance/earnings/:id` under `finance:read`. It returns the earning source's booking/session state, consultation mode, stop reason, rate snapshot, coin debit rows and session outbox event delivery state. It intentionally omits customer phone/email/contact fields and does not calculate INR payable values.

The Admin Finance page now has a per-entry **Source details** view for those facts. Focused service tests cover malformed IDs and the returned source/debit/event data. These changes are committed but await the latest CI result.


## Lifecycle regression coverage expanded

Additional service tests now exercise settlement draft creation and line insertion, draft submission, rejection and line release, approval with a fresh eligibility/amount check, and external payment recording that settles all included earning rows. These complement the earlier validation and source-detail tests. The tests are committed but await CI.
