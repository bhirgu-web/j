# INR Wallet Replacement — Source Dependency Audit

## Audit scope and verified branch

- Repository: `bhirgu-web/j`.
- Working branch: `feature/theme-cms-foundation`.
- PR: #1, currently open and unmerged.
- Audit basis: current PR changed-file inventory and source reads from the current branch. This is a source-level audit, not a runtime or database audit.

## Current implementation findings

### Wallet and recharge

- `apps/api/src/coin-wallet/coin-wallet.service.ts` is explicitly coin-denominated: `balance_coins`, `amount_coins`, `balance_after`, `COIN` currency, coin credit/debit and coin-specific transaction reasons.
- `apps/api/src/coin-wallet/coin-purchase.service.ts` creates coin package purchase orders and snapshots `coin_amount`.
- `apps/api/src/coin-wallet/coin-checkout.service.ts` creates Cashfree checkout for coin purchase orders. The payment gateway foundation can be reused conceptually, but this checkout currently funds Coins, not rupees.
- `apps/web/src/app/wallet/page.tsx` exposes Coins, coin packages, coin ledger and coin-specific customer messages. It must be replaced with INR balance, rupee recharge, INR ledger and rupee consultation status.
- `apps/web/src/app/api/customer/wallet/[...path]/route.ts` and `apps/web/src/app/api/customer/wallet/route.ts` proxy the legacy wallet API and require contract updates.

### Consultation booking and session

- `apps/api/src/coin-wallet/consultation-booking.service.ts` selects `consultation_coin_rates` and snapshots coin rates/minimum coin balance on bookings.
- `apps/api/src/coin-wallet/consultation-session.service.ts` checks the snapshotted minimum coin balance before session start.
- `apps/api/src/coin-wallet/consultation-billing.worker.ts` debits coin units per billing period and emits balance warning/exhaustion events.
- `apps/api/src/coin-wallet/consultation-transport-enforcement.worker.ts` consumes balance-exhausted events to end media rooms; adapt the event source to INR wallet exhaustion rather than removing the safety control.
- `apps/api/src/coin-wallet/consultation-chat.service.ts`, `consultation-notification.service.ts`, customer/Pandit consultation pages and RoomKit UI depend on active session state and billing notifications. Preserve these workflows while changing the financial source of truth.

### Admin, permissions and database

- Admin coin package management: `coin-package-admin.controller.ts` and `coin-package-admin.service.ts`.
- Admin consultation coin rate management: `consultation-coin-rate-admin.controller.ts` and `consultation-coin-rate-admin.service.ts`.
- Migration `0014_consultation_coin_wallet.sql` creates coin packages, coin purchase orders, coin wallets, coin transactions, consultation coin rates and coin sessions; it also adds `coin_purchase` payment purpose/reference.
- Migration `0015_coin_package_admin_permission.sql` adds coin package permissions.
- Migration `0016_consultation_coin_rate_scope_unique.sql` enforces unique coin-rate scope.
- Migration `0017_consultation_booking_coin_snapshot.sql` adds coin rate and minimum coin balance snapshots to bookings.
- Migrations `0018`–`0023` add session outbox, notifications, chat, 100ms room references and event-processing controls. These are session infrastructure and should be preserved/adapted, not blindly removed.
- Migrations `0025`–`0026` add Pandit finance and immutable settlement controls. Preserve their historical financial records and adapt only future earning source calculations after business-share/tax policies are approved.

## Required replacement boundaries

1. **New forward-only database migration:** add INR wallet accounts/ledger, INR top-up packages/orders and provider-capture references. Do not rewrite or delete migrations `0014`–`0017`, coin tables, or historical ledger rows.
2. **Payment purpose:** extend the payment schema for INR wallet top-ups with a dedicated order reference. Preserve original provider, provider order/payment IDs, captured amount, idempotency and reconciliation state. Never infer gateway refund provider from the currently configured primary provider.
3. **Wallet credit:** replace coin credit with a verified captured-INR credit. The same capture may credit exactly once only; exact amount/currency/provider/order matching is mandatory.
4. **Wallet debit:** replace coin debit with integer-paise debit, atomic per session/minute idempotency, serialized wallet locking and a database-enforced nonnegative balance.
5. **Booking/session snapshot:** replace coin rate fields for new bookings with immutable INR method, INR price-per-minute or fixed price, fixed duration and policy-version snapshots. Legacy columns remain for historical records.
6. **Billing worker:** implement INR per-minute debit and fixed-duration expiry. A per-minute session must stop before an unfunded minute; a fixed-duration session must stop at its snapshotted expiry. Adapt the existing outbox and transport-enforcement flow.
7. **Customer UI/API:** replace coin labels/fields and messages with INR wallet balance, recharge orders, INR transactions and consultation pricing. Never display Coins or a coin conversion ratio.
8. **Admin UI/API:** replace coin packages with INR recharge packages and coin rates with INR consultation pricing (per-minute or fixed-price/fixed-duration). Keep audit logs and RBAC.
9. **Pandit Finance:** link eligible earnings to captured INR payments and consultation debit snapshots. Do not compute Pandit payable amounts until share, commission and tax policy is approved.
10. **Removal:** delete/disable legacy coin routes, UI, permissions and workers only after the replacement endpoints, migrations, tests and customer/Pandit/Admin flows are ready.

## High-risk invariants and tests

- Duplicate/out-of-order provider webhooks never duplicate recharge credit.
- Unknown/pending payment is reconciled with its original provider before another attempt or refund.
- Cashfree recharge refund remains Cashfree; Razorpay recharge refund remains Razorpay.
- Concurrent consultation billing ticks cannot double-debit a minute.
- Wallet balance never becomes negative, including concurrent sessions.
- Customer cannot read or debit another customer's wallet.
- Session start requires sufficient INR balance or fixed-session amount; client cannot supply the rate or balance.
- Fixed-duration expiry and per-minute exhaustion both end the session and enforce media/chat transport restrictions.
- Recharge during an active consultation follows an explicitly approved policy; do not assume a pending recharge funds an active session.
- Wallet refunds, unused balance cash-out, cancellation/no-show and technical-failure entitlements remain disabled until owner policy is approved.
- Settlement records remain immutable; reversals use compensating records.

## Implemented source components on the feature branch

- Forward-only migration `0027_inr_wallet_foundation.sql` creates INR recharge packages/orders, INR wallet accounts, append-only INR ledger, INR consultation pricing scopes and new booking/session INR snapshot columns. It retains historical coin tables/columns.
- `apps/api/src/coin-wallet/inr-wallet.service.ts` adds authenticated-customer wallet balance, active recharge package listing, idempotent recharge-order creation, trusted captured-payment credit with persisted payment + captured provider-attempt checks, INR ledger listing, and an atomic per-minute debit primitive.
- `apps/api/src/coin-wallet/inr-wallet.controller.ts` exposes read/order/ledger routes under `/customer/inr-wallet`; the routes are registered in the existing module.
- `apps/api/src/coin-wallet/inr-wallet.service.spec.ts` adds unit coverage for paise debit, idempotent repeat, insufficient funds, and stop-before-next-unfunded-minute behavior.

These are source changes only. The INR wallet recharge order route does not yet create a provider checkout, and the trusted captured-payment credit method is not yet wired to a wallet-top-up webhook. The per-minute debit primitive is not yet connected to the active billing worker or media/chat enforcement. Fixed-duration upfront debit, INR booking/session start, Admin pricing/package configuration, customer UI replacement, refund integration and Razorpay checkout/failover remain outstanding.

## Not yet implemented / verification limits

- This audit does not claim provider checkout/webhook credit, active INR billing worker, fixed-duration consultation, Admin configuration, customer UI cutover or INR session enforcement is implemented.
- No production database is provisioned or migrated, no merchant credentials are configured, no live gateway payment/refund has been performed, and no deployment is LIVE.
- Latest documentation commits are on the feature branch. CI run #1216 was still in progress at the time of this audit; do not call the documentation update CI-verified until it completes.

## INR recharge checkout source update

- Added `inr-wallet-checkout.service.ts` as a separate Cashfree INR checkout path. It creates a provider-neutral `payments` record with purpose `wallet_topup`, references `wallet_topup_orders`, and stores the Cashfree provider order attempt. It does not call or credit the legacy Coin Wallet.
- Customer endpoint `POST /customer/inr-wallet/checkout` creates/returns the Cashfree payment session for an owned INR recharge order.
- Dedicated webhook endpoint `POST /webhooks/cashfree-inr` verifies the Cashfree signature against the raw request body, verifies the payment against Cashfree's server API, checks exact INR amount/currency/provider-order lineage, records capture and invokes the idempotent INR wallet credit hook.
- Customer reconciliation endpoint `POST /customer/inr-wallet/orders/:orderId/reconcile` checks payment status against Cashfree before allowing the customer to treat the recharge as paid/failed. Pending/unknown states remain reconciliation-required; the customer is told not to pay again.
- Checkout is intentionally Cashfree-only at this stage. Razorpay checkout/failover is not wired; no failover is attempted. Same-provider refund implementation remains outstanding.
- Added unit tests for webhook signature verification. Full API build, test suite, sandbox checkout, webhook delivery and reconciliation are not yet independently verified.
- The checkout requires Cashfree credentials, `CASHFREE_WEBHOOK_SECRET`, a public API URL and the application's raw-body webhook support. No credentials have been configured and no real/sandbox payment has been made.

## INR recharge package administration

- Added `wallet:manage` permission in migration `0028_inr_wallet_package_admin_permission.sql`; assigned to super_admin, admin and finance roles. No coin permission is reused.
- Added permission-guarded Admin endpoints: `GET/POST /api/v1/admin/inr-wallet/packages` and `PATCH /api/v1/admin/inr-wallet/packages/:id`.
- Package prices are accepted and stored as positive integer paise; API responses include paise and rupee display values.
- Package create/update actions write audit log entries. Package activation is explicit and defaults to inactive on creation.
- Added validation tests for decimal/unsafe paise and invalid activation values.
- Added Admin UI at `/inr-wallet` and a dashboard shortcut for creating, editing and activating INR recharge packages. The page uses the existing same-origin Admin API proxy and checks the administrator role before loading data.
- Role assignment exists in migration source only; it has not been applied to any deployed database. No seed packages or live recharge checkout have been configured.

## INR consultation pricing administration

- Added Admin-only APIs at `GET/POST /api/v1/admin/consultation-inr-rates`, `GET /options` and `PATCH /:id`.
- Added Admin UI at `/consultation-rates` and dashboard/sidebar navigation.
- Supports the two approved methods: INR per-minute and fixed INR price plus fixed duration; modes are video, audio and chat.
- Prices are accepted/stored as integer paise; fixed duration is a positive whole number of minutes (maximum 1,440).
- Rates may be service-wide (default) or overridden for a verified/active Pandit. Duplicate service/Pandit/mode scopes are rejected by the database unique index.
- Create/update actions are audited. The existing `wallet:manage` permission guards both INR recharge package and INR consultation rate administration.
- Validation tests cover paise precision, duration, pricing method and consultation mode.
- **Important:** This is pricing configuration only. Booking creation still has legacy coin dependencies; INR booking snapshots, customer price display, wallet debit, fixed-duration upfront debit, session entitlement and disconnect handling are not wired. Do not activate rates for production consultation billing until those replacement paths and regression tests are complete.

## Customer INR Wallet experience

- Replaced the customer `/wallet` page's Coins balance, coin packages and coin-ledger presentation with INR Wallet balance, INR recharge packages and INR transaction history.
- Added same-origin customer API proxy routes under `/api/customer/inr-wallet`; mutating requests require same-origin validation and the existing customer session cookie.
- Recharge creates an INR top-up order with an idempotency key, then requests the Cashfree INR checkout session. Return URLs use `inr_order_id` and trigger server-side reconciliation.
- The customer can explicitly reconcile an uncertain recharge; the UI warns against paying again while payment status is pending/unknown.
- Only Cashfree-verified capture can credit the wallet. UI does not expose Coins or coin purchase values.
- **Not live:** no credentials, public callback URLs, production webhook secret, database deployment, sandbox/production E2E, or deployment has been configured. Admin must create and activate packages first.
- Legacy booking/session billing and old coin API paths still exist for controlled migration. Do not claim the full consultation product has switched to INR until booking snapshots, actual wallet debit, fixed-duration debit and call/session enforcement are connected and tested.
- Added customer recharge-order history (latest 50 orders), including pending/needs-reconciliation states and a per-order reconciliation action so a customer can recover after leaving the checkout page.
- Cashfree return URL now carries the internal INR top-up order UUID (not the Cashfree provider order ID), matching the customer reconciliation endpoint's ownership lookup.

## Customer consultation booking cutover to INR snapshots

- New customer consultation booking requests now resolve active Admin-configured INR rates from `consultation_inr_rates`, preferring a Pandit-specific override over the service-wide default.
- New booking records persist `inr_rate_id` and an INR snapshot containing currency, exact paise/rupee price, pricing method, fixed duration, consultation mode, service and Pandit IDs.
- Customer booking list responses expose INR snapshot fields and no longer expose coin rate/minimum-balance fields.
- New bookings do not read or require a legacy coin wallet balance. No wallet debit or payment capture occurs when a booking request is submitted.
- Session start now explicitly refuses legacy coin-priced bookings. It also refuses INR bookings until INR billing worker and transport enforcement are implemented; fixed-duration sessions additionally remain blocked pending upfront debit and unused-time/disconnect policy.
- This fail-closed behavior prevents a new INR booking from falling through into the legacy coin session and billing worker. It is not yet a completed end-to-end INR consultation flow.
- Regression tests cover INR per-minute and fixed-duration snapshots, missing rates, invalid rate data and input validation.
- Added forward-only migration `0029_inr_booking_legacy_coin_columns_nullable.sql` so new INR bookings can leave legacy coin rate/snapshot/minimum fields NULL without inventing coin values; historical coin booking data is retained.

## INR per-minute session lifecycle and billing worker (source implemented; gated)

- New per-minute INR booking can now start a session only when the customer wallet has at least one complete minute of the immutable INR price. The first minute is debited atomically with session creation, preventing concurrent sessions from spending the same starting balance; subsequent completed minutes are debited by the worker.
- Session creation locks the booking and wallet, rejects legacy coin snapshots and fixed-duration rates, writes the INR price snapshot into the existing session lifecycle compatibility table, and transitions the accepted booking to `in_progress`.
- Migration `0030_inr_consultation_session_compatibility.sql` allows the legacy coin rate snapshot to be NULL for new INR sessions. Existing coin snapshots are preserved.
- Consultation billing worker has been changed to process only active sessions with a valid INR per-minute snapshot. It debits completed minutes through `InrWalletService.debitConsultationMinute` with a stable session/minute idempotency key and validates each debit against the session's immutable INR price.
- If the wallet cannot fund the next minute, or the snapshot is invalid, the worker ends the session and booking and writes an idempotent `balance_exhausted` or `billing_error` event. A warning event is queued when the wallet can fund this minute but not two full minutes.
- The 100ms transport enforcement worker now also processes `billing_error` stop events, not only balance exhaustion. Existing 100ms room lookup, participant presence and webhook lifecycle still use the compatibility session table.
- Added regression tests for INR session start, insufficient first-minute balance, fixed-duration and legacy booking rejection, worker minute debit/idempotency, catch-up, warning, stop and advisory-lock behavior.
- This does not mean live consultation is enabled. `CONSULTATION_BILLING_WORKER_ENABLED` remains opt-in; 100ms calls remain opt-in. No credentials, provider sandbox E2E, database deployment, monitoring/alerting or production approval is present.
- Important operational note: the compatibility session table retains its historical `consultation_coin_sessions` name while supporting INR session lifecycle. A later cleanup/rename must be forward-only and preserve existing 100ms/chat/event foreign keys and historical coin sessions.
- Fixed-duration consultation remains blocked. Disconnect/reconnect, cancellation/no-show, technical-failure refunds, unused time and extension policies remain undecided and must not be inferred.
- Customer and Pandit booking inbox APIs/UIs now display the saved INR rate snapshot rather than coin rates or minimum coin balances. Pandit booking list API returns `inr_rate_snapshot` and currency. New fixed-duration bookings are explicitly rejected until upfront debit, unused-time refund, cancellation and disconnect policies are approved; the Admin can configure the model but it is not customer-bookable.
- Session start now fails closed before opening a DB transaction or charging the first minute unless both `CONSULTATION_SESSION_START_ENABLED=true` and `CONSULTATION_BILLING_WORKER_ENABLED=true`. Video/audio additionally require `KPFJ_100MS_CALLS_ENABLED=true` and all required 100ms credentials, webhook secret, template and customer/Pandit participant roles. All gates remain disabled by default; do not enable until owner policy approval and sandbox E2E acceptance.
- Each successful minute debit and the session `last_billed_at` cursor advance are committed in the same PostgreSQL transaction. The worker passes the exact next minute end timestamp; the wallet service locks the active session, verifies that the timestamp is exactly one minute after the persisted cursor and verifies the amount against the immutable rate snapshot. This prevents stale worker cycles/restarts from repeatedly billing the same minute or skipping an unpaid interval.

## Latest refund source audit and database safety foundation

- The current API source contains `apps/api/src/payments/payment-routing.ts` only; there is no operational refund controller, refund service, Cashfree refund adapter or Razorpay payment/refund adapter yet.
- Migration `0013_payment_gateway_foundation.sql` created a basic `payment_refunds` table, but it did not by itself enforce original captured-attempt lineage or reserve pending refunds against the captured amount.
- Forward-only migration `0031_payment_refund_lineage_and_reservations.sql` now:
  - makes `payments.booking_id` nullable for wallet-top-up payments (the earlier Cashfree INR checkout inserts `NULL` for booking);
  - adds `payments.captured_amount_paise`, which must be populated only after server-side capture verification; historical captures are deliberately not backfilled from requested amounts;
  - extends refund states with `needs_reconciliation`;
  - adds immutable original attempt/order/payment ID snapshots, INR currency, actor/approver metadata and provider response fields;
  - adds a database trigger that requires a verified captured payment and the exact captured provider attempt for every active refund reservation;
  - serializes refund reservations on the payment row and prevents `created + pending + needs_reconciliation + processed` refunds from exceeding the verified captured amount;
  - prevents changing a refund's payment, provider, attempt, amount, idempotency key or original provider identifiers after creation.
- Cashfree INR reconciliation and webhook capture paths now persist `captured_amount_paise=amount_paise` only after provider status, currency and exact amount verification.
- This is a database/source safety foundation only. It does not send a refund to a provider, does not decide customer refund entitlement, and does not mark a refund complete. No Razorpay capture/refund flow exists yet.
- The checkout's booking-null insert is now supported by the forward-only migration; no historical payment rows are rewritten.


## Owner-approved unused wallet balance refund policy

- A remaining/unused INR wallet balance is not refunded automatically, including when a customer stops using the service or closes an account.
- The customer must submit an explicit refund claim/request for the unused balance. A claim is a request for review, not an approval or promise of payment.
- Admin has the final decision on each claim after case-by-case review of the circumstances and supporting information. The decision, approved amount, reason/evidence reference, reviewer and timestamp must be recorded in the audit trail.
- Any approved refund remains subject to the confirmed captured-payment amount, existing refund reservations, original provider/attempt lineage and same-provider rule. A Cashfree-funded recharge is refunded through Cashfree; a Razorpay-funded recharge through Razorpay. Never switch providers.
- No automatic wallet cash-out, auto-refund, or automatic refund on account closure is authorized.
- Consultation amounts already consumed/debited are non-tangible services and are not eligible for an automatic or ordinary Admin refund. A customer may raise an exceptional review request, but only Super Admin may review and decide it case by case; Super Admin may approve, reject or partially approve with documented reason/evidence, reviewer and timestamp in the audit trail. This is an exceptional discretionary review, not a customer entitlement or promise of refund. It must not create a negative wallet balance or be treated as automatic recovery/cash-out. Any approved refund remains subject to verified captured funds, existing reservations, the original captured payment/attempt and same-provider routing. Its Pandit/platform/tax accounting treatment must be recorded separately and must not rewrite historical consultation or settlement records.
- Provider acceptance is not completion; the customer claim remains pending until the original provider confirms/reconciliation establishes the refund outcome.


## Super Admin exceptional refund review schema (spent consultation charges)

- Owner policy: spent consultation charges for non-tangible services are not automatically refundable and cannot be approved by ordinary Admin. Exceptional claims are decided only by Super Admin, case by case, with approve/reject/partial approve, reason/evidence, reviewer and timestamp.
- Forward-only migration `0032_super_admin_exceptional_consultation_refunds.sql` creates `exceptional_consultation_refund_cases` with customer, captured wallet-top-up payment, exact captured provider-attempt snapshot, consultation booking and representative debit references, requested/approved paise amounts, evidence and decision state.
- Database guard requires a verified captured INR wallet-top-up payment and a same-customer consultation debit; final decisions must reference a user assigned the `super_admin` role, cannot exceed unreserved verified capture and are immutable once finalized. Source/evidence/provider-lineage fields are immutable after submission.
- This is only a review-record schema. Customer-authenticated claim source/history/submission APIs and wallet-page claim form now exist. Admin queue/escalation API and Admin page are implemented. Super Admin queue/decision API and review page are implemented. Latest changes still require CI validation. Provider refund execution, ledger posting and reconciliation worker do not exist.
- Critical: wallet funds are pooled, so the system must not assume a particular recharge funded a particular consultation debit. Funding linkage requires explicit evidence and manual review. A Super Admin approval is not a gateway refund and must not trigger payment automatically.
- Before execution, revalidate original captured payment/attempt, same-provider routing, captured amount and reservations, idempotency, provider reconciliation and separate Pandit/platform/tax accounting. No production migration or payment execution has occurred.
