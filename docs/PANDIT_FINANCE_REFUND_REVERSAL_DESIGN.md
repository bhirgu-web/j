# Refund, Dispute and Pandit Settlement Reversal Design — Phase 1

## Status and boundary

This is a policy-neutral engineering design proposal. It does not authorize a refund, reverse a settlement, move money, debit a Pandit's future earnings, or determine a customer entitlement. The owner must approve the business/accounting decisions in the final section before monetary workflows are implemented.

Target branch: `feature/theme-cms-foundation`.
Current finance foundation: migrations `0025` and `0026`; manual settlement only. No live payout is implemented.

## Current schema observations

- `payments` already includes `refund_pending`, `partially_refunded`, `refunded`, and `needs_reconciliation` states.
- `payment_refunds` records provider, payment/attempt, amount, provider refund ID, status, reason and idempotency key.
- `coin_transactions.reason` includes `refund` and `reversal`, but no approved policy determines how many coins may be reversed after some coins have been spent.
- Pandit earning entries and settlement batches have a `reversed` status, but no compensating-entry relation or reversal API.
- Migration `0026` protects paid settlement batches/lines and settled/reversed earning entries from mutation. Preserve this immutability.

These are schema capabilities, not proof that refund provider execution, webhook reconciliation, customer wallet clawback, dispute handling, or settlement reversal workflows are operational.

## Keep four accounting events separate

### 1. Customer payment refund (INR)

A refund returns some/all captured INR to the original customer payment through the same provider/payment lineage. It is not a Pandit settlement reversal and must not directly alter a Pandit's earning row.

Required controls:
- Only a captured payment can be refunded; never refund a pending/unknown payment until provider reconciliation confirms capture.
- Sum of successful plus pending refund reservations must not exceed captured amount.
- Each refund request has a unique idempotency key and provider refund ID when available.
- Provider response/webhook is authoritative for processed/failed state; a request accepted by provider remains pending until confirmed.
- Reconcile out-of-order/duplicate webhook events and unknown outcomes before retry.
- Customer payment state is derived from captured amount and confirmed refunds: captured, partially_refunded, refunded, or needs_reconciliation.
- Refund reason, actor, approver, amount, currency, provider, payment attempt, provider reference and timestamps are audited. Never store card/UPI secrets.

### 2. Coin wallet top-up refund / coin reversal

The customer paid INR for a coin package; coins may already have been spent across multiple Pandit consultations. A refund policy must decide how to handle unused and already-spent coins.

Possible policy models (owner decision required):
- **Unused-balance-only:** refund only the unspent coin value; reverse no more coins than the wallet's available balance.
- **Full package refund with clawback:** refund full INR and create a negative coin liability/collection workflow for already-spent coins. The present wallet schema forbids negative balances, so this requires a separately approved debt/receivable model; do not force a negative wallet.
- **Usage-adjusted refund:** calculate refund from a formally approved package allocation and consumed-coin valuation method. This requires an accounting valuation policy and cannot be inferred from the package price.

Until selected, do not auto-refund top-ups or silently debit coins. Any coin adjustment must be an append-only ledger transaction, reference the original purchase/payment and refund, be idempotent, and be reflected in the wallet balance atomically. A refund request must be held for manual review if the policy cannot determine the amount.

### 3. Pandit earning adjustment (before settlement)

A consultation dispute, refund, cancellation, no-show or technical failure may affect whether an earning is eligible. The owner must define which events qualify and how partial service is treated.

Policy-neutral engineering behavior:
- Place the affected earning entry on hold with a reason and case reference; do not delete or overwrite source facts.
- Exclude held/disputed/reconciliation-required entries from new settlement drafts.
- If a draft already includes the entry, lock the batch and prevent approval/payment until the case is resolved; do not silently remove the line from a submitted/approved batch.
- Resolution creates an audited decision: release hold, void eligibility with a reason, or create an approved adjustment record. The exact financial effect is owner policy.

### 4. Pandit settlement reversal (after settlement marked paid)

A paid batch represents an externally completed payment and is immutable. Never change its amount, delete its lines, or flip it to `reversed` as a status-only shortcut.

Proposed compensating model:
- Keep the original paid batch and lines unchanged.
- Create a separate reversal case referencing the original batch and the affected earning entries.
- Record the reason, evidence/reference, requested amount, currency, requester, reviewer, approval, timestamps and status.
- Require maker-checker: requester/preparer cannot approve their own reversal.
- Record the actual recovery method/reference separately: external repayment, approved offset against a future settlement, or write-off. These methods have different accounting implications and require owner approval.
- If recovery is not yet completed, show it as outstanding/recovery-pending; do not mark cash recovered merely because an offset was proposed.
- Any future offset must be explicit, approved, traceable to a later settlement, and must not edit the original paid batch.
- Use append-only debit/credit adjustment entries or a dedicated reversal ledger with foreign keys to original source records. Do not repurpose the existing `reversed` enum without a defined state machine and migration.

## Dispute and case workflow proposal

Suggested case states: `opened` → `under_review` → one of `released`, `adjustment_approved`, `refund_approved`, `rejected`, `recovery_pending`, `closed`.

- A case may concern a customer payment, coin purchase, booking/session, earning entry, or paid settlement.
- One case has an immutable event history; status transitions require actor, permission and reason.
- Opening a case can apply a temporary hold to affected *unpaid* earning rows and prevent new settlement allocation.
- Opening a case must not automatically refund a customer, claw back coins, or reverse a paid Pandit settlement.
- A paid settlement is never frozen by mutating it; a recovery case is opened against it.
- Provide customer/admin support escalation and a Pandit-visible neutral status where appropriate. Do not expose internal evidence or another user's private information.
- All mutations are idempotent and transactionally lock the case plus affected payment/earning/settlement rows.

## Permissions and maker-checker proposal

Separate permissions rather than one broad finance-admin role:
- `refund:read`, `refund:prepare`, `refund:approve`, `refund:record`
- `finance:dispute_read`, `finance:dispute_resolve`
- `finance:reversal_prepare`, `finance:reversal_approve`, `finance:recovery_record`

Require distinct actors for preparation and approval of refunds above an owner-defined threshold, all Pandit settlement reversals, and manual write-offs. Thresholds and role assignment require owner approval. Provider webhook handlers are system actors and must not be treated as human approvers.

## Mandatory invariants

1. No refund total exceeds the confirmed captured amount.
2. No refund is executed against an unresolved/unknown capture.
3. Duplicate API calls/webhooks cannot create duplicate refunds, coin adjustments, earning adjustments or recovery entries.
4. Coin balances never become negative under the current wallet contract.
5. No disputed/held/reconciliation-required earning is newly allocated or paid.
6. Paid settlement history is immutable; recovery uses separate compensating records.
7. No refund/reversal changes a consultation's historical coin debits or rate snapshot.
8. All manual decisions include actor, reason, timestamps, idempotency and audit trail.
9. Provider refund status is reconciled before marking customer money returned.
10. No bank transfer or Pandit payout is executed by this workflow in Phase 1.

## Owner decisions required before implementation

Please approve or define each item; engineering must not guess:

1. **Coin top-up refund model:** unused-balance-only, full refund with separate recoverable debt, or usage-adjusted refund.
2. **Customer consultation refund eligibility:** no-show, customer cancellation, Pandit cancellation, technical failure, short/partial session, duplicate charge, service not delivered.
3. **Partial-session valuation:** whether time/coins consumed, a minimum charge, or another method determines the refundable portion.
4. **Pandit earning treatment:** whether each case holds, reduces, voids or preserves an earning; how platform commission and taxes are adjusted.
5. **After-payment recovery:** external repayment, offset from future settlements, write-off, or combinations; who bears unrecoverable amounts.
6. **Approval thresholds and roles:** which refund amounts require second approval; who may open, approve, record and close cases.
7. **Evidence and time limits:** customer/Pandit dispute window, evidence requirements, response deadlines and escalation.
8. **Provider refund operating policy:** Cashfree/Razorpay provider-specific restrictions, supported refund windows, and manual reconciliation owner.
9. **Accounting/tax review:** GST/TDS and credit-note treatment confirmed by a qualified accountant/legal adviser.

## Safe next implementation sequence after approval

1. Finalize the written owner policy and have accounting/legal review where applicable.
2. Add a dispute/refund case ledger and state-transition model without changing existing paid rows.
3. Add payment refund request + provider adapter/reconciliation only after merchant credentials and sandbox tests are approved.
4. Add coin wallet adjustments only for the selected top-up policy.
5. Add earning holds/adjustments and settlement recovery/offset entries with maker-checker.
6. Add full lifecycle, concurrency, duplicate webhook, partial refund, cross-customer/Pandit isolation and immutable-history tests.
7. Run migrations and full CI; then sandbox E2E. Live execution remains separately disabled until explicitly approved.
