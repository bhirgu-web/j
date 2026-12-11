# ADR: Provider-aware consultations (Pandit + Jyotishi)

- Status: Proposed; implementation not yet enabled
- Scope: Phase 1 consultation booking, delivery, notifications and provider finance
- Applies to: `feat/kundli-calculation-core` integration after the existing foundation PR is reviewed
- Compatibility objective: existing Pandit bookings, sessions, messages, payment references and ledgers must remain readable and auditable

## Context

The current consultation path is Pandit-specific:

- `bookings.pandit_profile_id` is the provider link used by booking creation and session authorization.
- Session start and chat resolve the professional through `pandit_profiles`.
- Chat sender roles currently allow only `customer` and `pandit`.
- Session-event notification fan-out resolves only the assigned Pandit.
- Session end creates `pandit_earning_entries`; settlement batches and lines are Pandit-specific.
- INR consultation rates can be global or Pandit-specific. Jyotishi service selections currently do not create a bookable rate.
- Jyotishi profiles, services and availability now exist, but the Jyotishi offering API deliberately returns `bookable: false`.

A booking-only change would therefore create incomplete bookings that cannot reliably start, message, notify or settle.

## Decision

Use an explicit provider identity on every new consultation booking. Do not infer a provider from the authenticated actor, and do not overload Pandit profile IDs with Jyotishi IDs.

### 1. Booking provider identity

Add a migration that:

1. Adds `provider_type` to `bookings` with allowed values `pandit` and `jyotishi`.
2. Adds nullable `jyotishi_profile_id` referencing `jyotishi_profiles(id)`.
3. Backfills all existing rows with a Pandit profile to `provider_type='pandit'`.
4. Adds a check constraint requiring exactly one provider reference:
   - Pandit: `pandit_profile_id IS NOT NULL AND jyotishi_profile_id IS NULL`.
   - Jyotishi: `pandit_profile_id IS NULL AND jyotishi_profile_id IS NOT NULL`.
5. Retains the legacy `pandit_profile_id` column and its foreign key for compatibility; do not drop or reinterpret it.
6. Adds provider-scoped indexes for status/scheduled time and profile lookup.

Before enforcing the constraint, inspect all existing booking rows and any other writers. Migration must fail loudly on ambiguous rows rather than silently assigning an owner. New booking writes must set the provider type and exactly one profile ID in the same transaction.

### 2. Provider resolution and authorization

Create one shared provider resolver returning a discriminated identity:

- `{ providerType: 'pandit', profileId, userId, status }`
- `{ providerType: 'jyotishi', profileId, userId, status }`

Use it in booking acceptance, session start/stop, chat, 100ms participant authorization, billing workers, notification fan-out and finance source creation.

Authorization rules:

- Customer access is scoped to `booking.customer_id`.
- Professional access requires both the matching provider type and the authenticated professional's owning user ID.
- A Pandit identity can never authorize a Jyotishi booking, or vice versa, even if UUID values happen to match.
- Admin/Super Admin access uses explicit booking/provider targets and dedicated permissions; it must not impersonate the professional.
- Suspended/inactive providers cannot accept or start consultations. Existing records remain available for audit and customer support under separate permissions.

### 3. Booking and pricing

Keep service eligibility, provider availability and price configuration separate:

- Pandit eligibility uses active `pandit_profiles` + `pandit_services`.
- Jyotishi eligibility uses active `jyotishi_profiles` + active `jyotishi_services`.
- Service must be published and support the requested online delivery mode.
- Availability must be checked against the selected provider's own availability rules, timezone and booking conflicts.
- Add provider-aware INR pricing with an explicit provider type/profile scope, immutable price snapshot on booking, currency INR and integer paise.
- Jyotishi must not choose or override customer-facing prices from the self-service API. Admin/Finance pricing changes require a separate permission, audit record and effective-date policy.
- Reject booking when no valid provider-specific or approved global rate exists. Never silently fall back to another provider's rate.
- Preserve the current fail-closed gates for session start, billing worker, fixed-duration pricing and 100ms until policy and sandbox checks are complete.

### 4. Sessions, chat and video

- Session records remain linked to a booking; the booking's provider identity is the source of truth.
- Extend the actor type to `customer | pandit | jyotishi` and verify provider type + owner user ID on every operation.
- Extend chat sender-role constraints and message validation to include `jyotishi`; keep the sender's actual user ID and booking scope.
- Ensure session event workers, transport enforcement and 100ms webhooks resolve provider identity through the shared resolver.
- Configure separate 100ms participant role names for Pandit and Jyotishi, or use a reviewed provider-role mapping. Missing credentials/roles must keep video/audio disabled.
- Never allow a professional to access another provider's session by guessing a booking UUID.

### 5. Notifications

Keep recipient identity as a user ID, but derive the professional recipient from the booking's explicit provider type:

- Customer receives the customer event.
- Assigned Pandit receives the event only for a Pandit booking.
- Assigned Jyotishi receives the event only for a Jyotishi booking.
- Deduplicate by event + recipient and retain read-state ownership.
- Add tests for both provider branches, no duplicate recipients, missing provider rows and cross-provider isolation.
- Do not expose a Jyotishi notification API until the event producer and recipient fan-out are both deployed.

### 6. Provider finance and settlement

Do not insert Jyotishi activity into Pandit-only ledgers.

Introduce a provider-neutral immutable earning ledger and settlement model with:

- `provider_type` plus exactly one provider profile reference.
- Booking and consultation-session references with uniqueness/idempotency.
- Gross, platform commission, tax/withholding and provider net values in integer paise, with currency and policy version snapshots.
- States such as `policy_pending`, `eligible`, `held`, `settled`, `reversed`.
- Settlement batch/line ownership tied to the same provider identity.
- Separation of preparer, approver and payment recorder; no self-approval.
- Append-only/reversal semantics; paid ledger entries are never edited or deleted.
- Explicit finance permissions and audit events for read, prepare, approve, record payment, hold and reversal.

Backfill or bridge existing Pandit finance records without changing their amounts or status. A reconciliation report must prove one-to-one mapping before any legacy write path is retired.

### 7. Admin and professional APIs

- Admin booking views expose provider type and the correct provider identity/name.
- Admin can manage provider assignment only with a dedicated permission and an audited explicit target.
- Pricing, refunds, settlement, private chat/session access and verification-document access remain separate permissions.
- Super Admin may access ordinary Admin APIs and professional operational APIs only through explicit authorization and target IDs; this is not an impersonation bypass.
- Professional self-service APIs remain owner-scoped.

## Required migration and rollout sequence

1. Inventory all booking writers, triggers, workers, webhook handlers, finance queries and admin reports; record row counts and orphan checks.
2. Add provider identity columns, safe backfill and constraints; keep Pandit compatibility fields.
3. Add shared provider resolver and unit tests for both provider types and cross-provider denial.
4. Add Jyotishi booking creation + provider-specific price snapshot, still behind a disabled feature flag.
5. Migrate session start/stop, chat, video/webhook and transport workers.
6. Migrate notification fan-out and test both recipients.
7. Add provider-neutral earning/settlement ledger, dual-control workflows and Pandit reconciliation.
8. Update Admin/Super Admin APIs, reports and audit events.
9. Run full database migration tests, API unit/integration tests, end-to-end customer-to-provider flow, payment/refund reconciliation and security tests.
10. Enable Jyotishi booking only after production DB migration, sandbox payment/session verification, operational support and finance policy sign-off.

## Non-goals and safety gates

- This ADR does not enable Jyotishi customer booking, charge a customer, create a session or promise provider payouts.
- It does not certify the automated Kundli/astrology calculation engine.
- It does not remove the Pandit schema or change existing Pandit booking ownership.
- It does not authorize admin impersonation.
- No migration is run against a live database by this change.
- Do not set `bookable: true` until the complete vertical flow and rollback plan pass review.

## Acceptance criteria

- Existing Pandit bookings retain identical provider ownership and can complete the existing supported lifecycle.
- A Jyotishi booking can be created only for an active, eligible Jyotishi offering with a valid Admin-approved rate and available slot.
- Customer, Pandit and Jyotishi session/chat authorization is isolated by provider type and owner.
- Notifications reach exactly the customer and the assigned professional.
- Ended sessions create exactly one correctly owned earning entry.
- Settlement dual control, immutable ledger and audit guarantees apply to both provider types.
- All failure paths are fail-closed; feature flag remains off until end-to-end verification.
