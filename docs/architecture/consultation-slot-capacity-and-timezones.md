# Consultation slot capacity and provider timezones

## Decision

Scheduled consultation capacity is configured per active INR rate (service + consultation mode + optional Pandit override), not as a global hardcoded duration. This matches the existing rate scope and allows a provider-specific rate to reserve a different maximum slot length without changing the service catalogue.

For `per_minute` rates, Admin must configure `max_slot_duration_minutes` before a scheduled booking can be created or rescheduled. Do not infer it from the wallet balance, price, a nullable service duration, or an arbitrary default. Unscheduled consultation requests may continue to use the existing flow.

For `fixed_duration` rates, the configured fixed duration is the slot duration once the fixed-duration billing workflow is implemented. Fixed-duration bookings remain disabled until upfront debit, unused-time refund, and disconnect rules are approved and implemented.

## Admin configuration

Extend the existing Admin INR consultation-rate management workflow:

- Add nullable integer `max_slot_duration_minutes` to `consultation_inr_rates`, constrained to 1..1440 when present.
- Require this value for active `per_minute` rates used for scheduled bookings.
- Expose it in Admin list/create/update DTOs and audit metadata.
- Keep the existing rate precedence: Pandit-specific rate overrides service-wide rate.
- A rate without a configured maximum is not eligible for scheduled booking/rescheduling. Never silently substitute 30, 60, or 90 minutes.
- Changes apply to future scheduling decisions. Existing booking snapshots preserve the duration policy used when they were created; any legacy booking without a snapshot must fail closed for rescheduling until Admin explicitly resolves it.

## Timezone policy

The Pandit weekly availability schedule has one IANA timezone per profile schedule. The Pandit may select it when saving availability; validate it with the runtime timezone database before persistence. Store the same timezone on each availability row (or normalize it to a profile-level column in a later schema refactor). Admin read APIs must return it.

Do not hardcode `Asia/Kolkata` in scheduling queries. Convert proposed instants into the stored provider timezone when deriving weekday and local wall-clock time. Reject invalid or missing timezones; do not fall back silently. Existing availability rows already store `Asia/Kolkata`, so migration preserves their current meaning.

## Conflict and availability rules

For a candidate appointment with start `t` and configured duration `d` minutes:

- Candidate interval is half-open: `[t, t + d)`.
- A provider is unavailable if this interval overlaps any other accepted, scheduled, or in-progress booking for the same provider. Half-open intervals permit one booking to end exactly when the next begins.
- Lock the provider profile row before checking capacity so concurrent reschedules for the same provider serialize.
- Check the full interval against the provider's weekly availability, not only its start instant. The interval must fit wholly inside one published availability window in the provider timezone.
- Exclude the booking being rescheduled from conflict checks.
- Keep the existing pending-reschedule uniqueness rule and conditional status update.
- Repeat the same checks when the Pandit accepts a proposal; customer-side checks alone are not authoritative.
- For legacy rows without a duration snapshot, fail closed rather than assuming a duration.

## Booking snapshot

When a scheduled booking is created, snapshot the selected rate ID, pricing method, maximum slot duration, and provider timezone alongside the existing immutable rate snapshot. A later Admin rate change must not retroactively alter the reserved interval for an existing booking.

## Rollout and compatibility

1. Add the nullable database column and constraints without changing existing rows.
2. Extend Admin rate APIs and UI to configure the duration.
3. Extend Pandit availability input/read APIs with validated IANA timezone.
4. Snapshot duration and provider timezone on new scheduled bookings.
5. Apply interval-overlap and full-window checks to customer reschedule requests and Pandit approval.
6. Add regression tests for adjacent slots, partial overlap, containment, cross-midnight/timezone boundaries, invalid timezone, missing duration, provider-specific rate precedence, and concurrent reschedule attempts.
7. Keep fixed-duration billing disabled until its separate money-flow controls are complete.

No production migration or deployment is implied by this decision record.
