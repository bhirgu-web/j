> **LEGACY IMPLEMENTATION INVENTORY — NOT THE APPROVED PRODUCT DESIGN.** The owner has rejected Coins and approved an **INR Wallet**: customers recharge in INR through a verified gateway and consultation charges are deducted from that rupee balance. This document records the old coin implementation only so it can be safely replaced. Do not deploy coin-denominated behavior. Follow [INR-only payments and same-provider refunds](INR_ONLY_PAYMENTS_AND_REFUNDS.md) and [INR Wallet and Consultation Billing](INR_WALLET_AND_CONSULTATION_BILLING.md). Preserve old records and replace the legacy coin behavior with INR-denominated equivalents.

# Consultation Coin Wallet Payments

## Current implementation

The customer wallet has a separate INR top-up checkout. Coins are not accepted for product, puja-material or other direct INR purchases.

Customer endpoints (all require the customer session):

- `GET /api/v1/customer/wallet`
- `GET /api/v1/customer/wallet/packages`
- `POST /api/v1/customer/wallet/orders` with `Idempotency-Key` and `{ "packageId": "..." }`
- `GET /api/v1/customer/wallet/orders`
- `GET /api/v1/customer/wallet/orders/:orderId` for the authenticated customer's own order status
- `POST /api/v1/customer/wallet/orders/:orderId/reconcile` to request a server-side Cashfree status check for that customer's order
- `GET /api/v1/customer/wallet/transactions`
- `POST /api/v1/customer/wallet/checkout` with a new `Idempotency-Key` and `{ "purchaseOrderId": "..." }`

The checkout endpoint currently creates a Cashfree order and returns its `paymentSessionId`. A frontend must use the supported Cashfree checkout SDK and must never mark an order paid based on a browser callback.

Webhook endpoint:

- `POST /api/v1/webhooks/cashfree`

The API preserves the original request bytes, validates the Cashfree HMAC signature using the timestamp plus raw body, and then verifies a successful payment against Cashfree's server-side order-payments API. It checks the provider payment ID, INR currency and exact amount against the server-side purchase order before marking the payment captured and crediting the wallet. Webhook inbox rows and wallet ledger idempotency protect duplicate deliveries. The authenticated reconciliation endpoint independently fetches all payment attempts for the known Cashfree order: any exact-amount INR SUCCESS is captured and credited idempotently; PENDING, empty or ambiguous results remain unresolved; only a complete list of conclusive FAILED/USER_DROPPED results closes the purchase as failed. A browser redirect is never treated as payment proof.

## Required environment configuration

Set these only in the dedicated Karma Phal Jyotish API environment:

- `CASHFREE_CLIENT_ID`
- `CASHFREE_CLIENT_SECRET`
- `CASHFREE_WEBHOOK_SECRET`
- `CASHFREE_ENVIRONMENT=sandbox` for testing; use `production` only after merchant approval and end-to-end sign-off
- `CASHFREE_API_VERSION=2025-01-01`
- `PUBLIC_API_URL` as the public HTTPS origin of this API, without a trailing slash

Never put provider secrets in browser/mobile environment variables, source code, logs, or the Git repository. Configure the Cashfree webhook URL as `PUBLIC_API_URL/api/v1/webhooks/cashfree` and subscribe to payment success/failure events.

## Safety and rollout limits

- No credentials have been configured by this implementation.
- No Cashfree merchant account, webhook endpoint or production payment has been created or tested.
- Razorpay remains the planned backup, but automatic failover is deliberately not enabled in this checkout path yet. It must wait for provider-health checks and reconciliation that can prove the original Cashfree order was not paid or left unresolved.
- Network timeouts and provider 5xx responses are marked `needs_reconciliation`; customers are told not to pay again while the original attempt is uncertain.
- A customer wallet page now presents balance, active packages, recharge orders, coin ledger history, Cashfree checkout handoff and authenticated reconciliation after return. It is not production-verified until packages are configured and the full provider/browser/webhook flow passes sandbox tests.
- Do not enable live checkout until sandbox tests, webhook delivery, duplicate/out-of-order event tests, reconciliation, merchant KYC and live credential review are complete.


Optional customer return URL: set `PUBLIC_WEB_URL` to the public website origin (for example, the production website origin) so Cashfree can return customers to `/wallet?order_id={order_id}` after checkout. Keep `PUBLIC_API_URL` configured separately for webhook delivery.

## Admin coin package management

The Admin portal's Coin Package Management section uses these protected endpoints:
- `GET /api/v1/admin/coin-packages` — list all packages, including inactive packages.
- `POST /api/v1/admin/coin-packages` — create a package with `code`, `displayName`, optional `description`, integer `coinAmount`, integer `pricePaise`, and optional `isActive` (defaults to false).
- `PATCH /api/v1/admin/coin-packages/:id` — update only supplied fields; use `isActive` to activate/deactivate.

These endpoints require the `coins:manage` permission, granted to the `super_admin`, `admin`, and `finance` roles by migration `0015_coin_package_admin_permission.sql`. Every create/update writes an audit log. Packages are deactivated rather than deleted. Purchase orders retain their coin and INR amount snapshots, so future package edits do not alter existing orders. Admin UI is available from the Coin Packages section of the Admin dashboard.

Admin UI accepts the displayed package price in rupees and sends the exact rounded paise integer to the API. New packages are inactive by default unless the Admin explicitly selects “Create as active”. Packages are deactivated, not deleted, to preserve historical purchase references.

## Admin consultation coin-rate configuration

Protected endpoints (permission `coins:manage`):
- `GET /api/v1/admin/consultation-coin-rates` — list configured rates.
- `POST /api/v1/admin/consultation-coin-rates` — create a rate.
- `PATCH /api/v1/admin/consultation-coin-rates/:id` — update supplied fields.

A rate is scoped to a service, optional Pandit profile (null means the service-wide default), and one consultation mode (`video`, `audio`, or `chat`). Admin configures `billingUnit` as an identifier, integer `coinsPerUnit`, integer `minimumStartBalanceCoins`, and activation state. The warning threshold remains database-controlled at 60 seconds. All changes are audit logged. These are configuration records only: no live booking/session billing worker or video/audio/chat transport enforcement is enabled by this API.

The Admin rate editor loads service choices from the `services` table and Pandit overrides from verified/active Pandit profiles. An empty Pandit selection is the service-wide default. Migration `0016_consultation_coin_rate_scope_unique.sql` enforces one rate record per service + Pandit scope + consultation mode; duplicate scopes must be edited rather than duplicated.


## Customer consultation booking requests

- `POST /api/v1/customer/consultations/bookings` (customer bearer session) accepts `serviceId`, `panditProfileId`, `consultationMode` (`video`, `audio`, `chat`), optional `scheduledAt`, `timezone`, and `customerNotes`.
- `GET /api/v1/customer/consultations/bookings` lists only the authenticated customer's consultation bookings.
- The service must be published, the selected Pandit must be active and have an active `pandit_services` mapping, and an active coin rate must exist for the selected service/mode. A Pandit-specific rate takes precedence over the service-wide rate.
- The customer's wallet must already meet the configured minimum starting balance. Booking requests do not debit coins.
- The selected rate, billing unit, coin amount, minimum balance and 60-second warning threshold are snapshotted on the booking so later Admin rate edits do not silently alter an existing request.
- New requests enter `requested` status. This endpoint does not accept a booking, start a consultation, charge coins, create a communication session, or connect video/audio/chat. Those are separate workflow steps and must be implemented with Pandit acceptance, server-authoritative session start, billing ticks and transport enforcement.
- Customer web proxy: `/api/customer/consultations/bookings`; mutations require same-origin request checks and the HttpOnly customer session cookie.


## Consultation session start

- Customer: `POST /customer/consultations/bookings/:bookingId/start`
- Assigned Pandit: `POST /pandit/consultations/bookings/:bookingId/start`
- Both routes require their respective authenticated session.
- The service locks the booking and Pandit profile, verifies exact customer/Pandit ownership, requires an active Pandit and an accepted coin consultation booking, then locks and rechecks the customer's wallet against the booking's snapshotted minimum balance.
- Session creation and booking transition to `in_progress` occur in one database transaction; the unique booking reference prevents a second session. A retry of an already active session returns that same session. Ended sessions are not silently restarted.
- Session rate snapshot is copied from the booking. The start event is audit logged.
- This endpoint does not debit coins or create a provider room. A 100ms room is provisioned only when an authorized participant requests a join token. Chat messages use the separate database-backed consultation chat API. The billing worker and provider transport-enforcement worker are separate, explicitly disabled-by-default processes. Do not treat a session row alone as proof that a participant has joined a live call.
- Customer same-origin proxy: `/api/customer/consultations/bookings/:bookingId/start`. Pandit Portal uses its authenticated Pandit API proxy.


## Server-side consultation billing worker

- Migration: `0018_consultation_session_event_outbox.sql` creates a durable event outbox for one-minute balance warnings, balance exhaustion and billing errors.
- Worker: `ConsultationBillingWorker` polls every 10 seconds when `CONSULTATION_BILLING_WORKER_ENABLED=true`. It uses a PostgreSQL advisory lock so only one worker cycle across API replicas processes sessions at a time.
- Initial supported billing unit is `per_minute` for video, audio and chat. Session start rejects other billing units rather than allowing an unbilled session. Other units such as per-message chat need a separately designed event-based billing implementation.
- Each completed minute debits the snapshotted `coinsPerUnit`. The stable session/minute idempotency key, booking lock, session lock, wallet lock and atomic `last_billed_at` update prevent duplicate debit after concurrent cycles or process restart.
- If the wallet cannot cover the next full billing unit, the session and booking are ended without a negative balance; any remaining coins are preserved. An exact zero balance also ends the session. Both outcomes enqueue one unique `balance_exhausted` event in the same transaction as the stop.
- When the remaining wallet funds at most one further minute, one unique `balance_warning` event is added to the outbox. This is a durable event, not proof that the customer has received a push/in-app/SMS notification.
- **Notification delivery is not yet implemented.** Outbox events remain pending until a separately configured delivery adapter/worker is added. Video/audio provider disconnection and chat-send blocking are also not yet implemented; do not enable live consultations until those transport controls and notification delivery are tested.
- The worker is disabled by default. Do not set `CONSULTATION_BILLING_WORKER_ENABLED=true` in production until the payment/coin rates, provider transport, event delivery, reconciliation and end-to-end session tests are approved.


## In-app consultation notifications

- Migration: `0019_consultation_session_notifications.sql` creates recipient-scoped inbox rows and a database trigger that creates one notification for the customer and one for the assigned Pandit whenever a consultation session event is inserted.
- Customer API: `GET /customer/consultations/notifications`, `POST /customer/consultations/notifications/:notificationId/read`.
- Pandit API: `GET /pandit/consultations/notifications`, `POST /pandit/consultations/notifications/:notificationId/read`.
- Both APIs require their respective authenticated session. Queries and read updates are scoped to the authenticated recipient; another user's notification ID returns not found.
- Customer wallet and Pandit booking inbox poll the notification inbox every 15 seconds and display balance-warning, balance-exhausted and billing-error notices. This is in-app polling, not push notification, SMS, email or a real-time WebSocket.
- A warning event appears only after the billing worker records it. The one-minute warning is therefore a durable in-app alert event, but not a guarantee that the user sees it at the exact 60-second boundary if the app is closed or disconnected.
- Balance exhaustion event is persisted transactionally with the session stop. The actual media provider disconnect and chat message rejection still require transport integration.


## Consultation customer and Pandit status screens

- Customer consultation status and alert screen: `/consultations`. It polls the authenticated booking list and notification inbox every 15 seconds, allows the customer to start an accepted booking, and displays active/completed status.
- Pandit booking inbox: `/bookings`. It shows assigned booking state, allows accept/decline and session start, and polls the Pandit notification inbox every 15 seconds.
- Customer wallet links to `/consultations` and displays consultation alerts as well.
- Customer `/consultations` and Pandit `/bookings` now include database-backed consultation chat and a 100ms RoomKit video/audio join panel for eligible active sessions. Chat is separate from 100ms and uses authenticated polling APIs. The RoomKit join panel is source-integrated, but calls are not verified against a real workspace and remain unavailable unless the server-side 100ms call configuration is enabled. Do not advertise or charge for live video/audio consultations until sandbox calls, warning delivery, disconnect enforcement, reconnect policy and operational monitoring are verified.


## In-platform consultation text chat

- Migration: `0020_consultation_chat_messages.sql` stores text-only messages against the active consultation session.
- Customer API: `GET/POST /customer/consultations/bookings/:bookingId/messages`.
- Pandit API: `GET/POST /pandit/consultations/bookings/:bookingId/messages`.
- Only the authenticated customer who owns the booking and the Pandit assigned to that booking can read or send messages. Both booking and coin session must remain `in_progress` / `active`; ended sessions reject further chat.
- Text only, max 2,000 characters, max 20 messages per sender per minute. No attachments, phone/email exchange, or external WhatsApp/Telegram handles/links.
- Detectable mobile numbers, emails, messaging handles and external contact links are blocked before persistence. This is a best-effort text filter, not a guarantee against obfuscation, images, spoken contact details or off-platform sharing.
- Customer `/consultations` and Pandit `/bookings` pages display active-session chat and poll chat history with the status refresh. Customer same-origin proxy protects mutations; Pandit proxy enforces same-origin mutation checks.
- This is database-backed polling chat, not WebSocket/push. Video/audio calling is not integrated. No file/media upload, call recording, transcription, or external contact exchange is enabled.
- Do not advertise video/audio consultation as operational until a provider is selected, privacy/security reviewed, join-token and webhook flows implemented, and real end-to-end tests pass.

## 100ms video/audio provider foundation

- Provider: 100ms is the selected Phase 1 video/audio provider. This is a backend integration foundation only; no 100ms workspace, credentials, paid usage, room template, client SDK, or production deployment has been configured or verified.
- Migration: `0021_100ms_consultation_rooms.sql` adds provider and room references to consultation sessions.
- Customer endpoint: `POST /customer/consultations/bookings/:bookingId/join-token`.
- Pandit endpoint: `POST /pandit/consultations/bookings/:bookingId/join-token`.
- Both endpoints require the respective authenticated participant, verify exact booking ownership/assignment, require an active consultation session and in-progress booking, and return a participant-specific 15-minute 100ms auth token. Calls fail closed unless the call flag, access key, app secret, room template ID and webhook authentication secret are configured.
- The API creates a 100ms room on first authorized join and stores its room ID against the consultation session. Customer web proxy is available at `/api/customer/consultations/bookings/:bookingId/join-token`; Pandit Portal uses its authenticated Pandit API proxy.
- Required secrets/configuration on the dedicated Karma Phal Jyotish API only: `KPFJ_100MS_ACCESS_KEY`, `KPFJ_100MS_APP_SECRET`, `KPFJ_100MS_TEMPLATE_ID`, `KPFJ_100MS_WEBHOOK_SECRET`, `KPFJ_100MS_CUSTOMER_VIDEO_ROLE`, `KPFJ_100MS_PANDIT_VIDEO_ROLE`, `KPFJ_100MS_CUSTOMER_AUDIO_ROLE`, `KPFJ_100MS_PANDIT_AUDIO_ROLE`. Never put the app secret or webhook secret in a web/mobile environment or source control.
- Configure the 100ms workspace data/media region to India and confirm the account's region entitlement and contractual data-residency terms directly with 100ms before production. Room template roles must permit the required camera/microphone behavior; audio-only policy is not yet enforced by the app.
- The browser RoomKit UI, zero-balance end-room worker and authenticated provider webhook receiver are now source-integrated in later commits. Retry-safe room provisioning after an ambiguous provider timeout, room cleanup/reconciliation, provider workspace configuration and real provider tests remain outstanding. A returned join token alone is not a complete working call experience.
- The RoomKit join UI is present, but the backend fails closed while `KPFJ_100MS_CALLS_ENABLED` is not `true` or any required provider credential/template/webhook secret is missing. Keep that flag false and keep `CONSULTATION_BILLING_WORKER_ENABLED` false until sandbox end-to-end tests, webhook reconciliation, warning delivery, zero-balance room/chat enforcement, reconnect/disconnect billing policy and operational monitoring are complete. Do not enable paid usage before the project owner reviews the provider configuration.


### Customer and Pandit RoomKit UI

- Both customer consultations and Pandit booking pages now include a 100ms RoomKit Prebuilt join panel for video/audio sessions.
- Web dependencies use `@100mslive/roomkit-react@^0.6.4`; SDK UI is dynamically loaded client-side only. Server-issued `authToken` is passed to RoomKit; no room code or management secret is exposed to the browser.
- Room creation explicitly requests the India region (`region: "in"`). The template must define four separate roles: customer-video, Pandit-video, customer-audio and Pandit-audio. Audio roles must have camera publishing disabled in the 100ms template; video roles may publish camera. Disable RoomKit's built-in chat (the platform's separately moderated in-app chat remains the supported messaging surface) and keep recording disabled.
- Calls remain disabled unless `KPFJ_100MS_CALLS_ENABLED=true` and all provider credentials/template/webhook-authentication/role variables are configured. **Do not enable this flag yet:** the app still needs automated zero-balance room termination, provider webhook reconciliation, billing/transport E2E tests and session end handling before real consultations can safely run.
- The RoomKit interface is source-integrated but not yet verified against a configured 100ms workspace, browser permissions, real devices, or a sandbox room. It must not be described as a live calling feature until those checks pass.


### Zero-balance media termination worker

- `ConsultationTransportEnforcementWorker` consumes durable `balance_exhausted` events created atomically with the wallet/session stop.
- For sessions with a 100ms room, it calls the official active-room end endpoint and locks that room so the ended consultation cannot rejoin. For text-only sessions or calls where no 100ms room was provisioned, it acknowledges that no media room needs disconnection.
- The worker claims events using PostgreSQL `FOR UPDATE SKIP LOCKED`, has a recoverable processing lease, and applies retry backoff after provider failures. A 404 from the active-room end endpoint is reconciled as already inactive.
- It polls only when `KPFJ_100MS_CALLS_ENABLED=true`. The billing worker must also be explicitly enabled with `CONSULTATION_BILLING_WORKER_ENABLED=true` for elapsed-minute billing to produce zero-balance events.
- This is code-level enforcement only; it has not been validated against a real 100ms workspace or network-failure scenarios. Do not enable either worker in production before webhook callbacks, sandbox tests and operational monitoring are complete.


### 100ms provider webhook reconciliation

- Receiver: `POST /api/v1/webhooks/100ms` (public provider callback; not a customer/Pandit browser endpoint).
- Configure the 100ms workspace webhook URL as `https://<API_HOST>/api/v1/webhooks/100ms`.
- In the 100ms Dashboard webhook configuration, add the custom secret header `x-kpfj-webhook-secret` with a privately generated high-entropy value. Set the same value as `KPFJ_100MS_WEBHOOK_SECRET` in the dedicated API runtime. Do not commit or expose it to a browser.
- 100ms standard webhook documentation describes custom secret headers and IP allowlisting. The documented `x-100ms-signature` HMAC signature is specifically described for HIPAA workspaces; do not assume that signature is present for a regular workspace. This receiver therefore authenticates using the configured secret header and constant-time comparison. Confirm the workspace's webhook security options before enabling callbacks.
- The receiver reads the exact raw request body, enforces a 256 KiB limit, validates the event envelope, and records provider event IDs uniquely so repeated webhook deliveries are idempotent.
- `peer.join.success` and `peer.leave.success` update per-peer presence records. A single peer leaving does not end the consultation because the other participant may remain connected or the peer may reconnect.
- `session.close.success` and `room.end.success` end only the matching active consultation session, complete its in-progress booking and mark participant presence left. A balance-exhausted session is not reopened or overwritten.
- Event payloads are not stored wholesale; only event identifiers, event type and selected provider identifiers are retained.
- 100ms retries webhook delivery three times when the receiver does not return HTTP 200. The database transaction ensures a failed processing attempt is rolled back so a retry can be safely processed.
- This is source-level integration only. No 100ms workspace or webhook has been configured, and no provider callback has been received or verified. Do not enable calls until the webhook secret header is configured in the provider dashboard and real sandbox callbacks are verified.

- Automated source tests cover webhook secret rejection, malformed/oversized payloads, duplicate event delivery, participant leave without ending the session, definitive session close, authorized room provisioning, unauthorized customer denial, chat-only rejection, room reuse, and zero-balance provider termination/retry paths. These tests must pass in CI before merge; they do not replace a real 100ms workspace sandbox test.
