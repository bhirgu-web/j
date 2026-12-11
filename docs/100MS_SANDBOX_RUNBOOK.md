# 100ms Sandbox Setup and Verification Runbook

## Status and safety

This runbook is for the Karma Phal Jyotish project only. It does not authorize creating a 100ms account, enabling paid usage, provisioning production rooms, merging PR #1, or deploying the application.

Current status:
- Provider code and automated tests are integrated on `feature/theme-cms-foundation`.
- No 100ms workspace, room template, API credentials, webhook secret, or provider callback has been configured or verified.
- Calls and billing workers are disabled by default.
- Do not enable customer-facing calls or real coin debits until every required sandbox test below passes.

## 1. Create or select a 100ms workspace

1. Sign in to the 100ms Dashboard using an account controlled by the project owner.
2. Use a development/sandbox workspace or a clearly identified development app.
3. Confirm that the workspace supports the India region. Ask 100ms to confirm any region/data-residency entitlement and contractual terms before production use.
4. Do not enable recording, transcription, livestreaming, or built-in chat for this integration.

No account or workspace is created by this runbook.

## 2. Create the room template

Create one consultation template and record its template ID. Configure four distinct roles:

| Role environment variable | Intended participant | Media permissions |
|---|---|---|
| `KPFJ_100MS_CUSTOMER_VIDEO_ROLE` | Customer | Camera + microphone |
| `KPFJ_100MS_PANDIT_VIDEO_ROLE` | Assigned Pandit | Camera + microphone |
| `KPFJ_100MS_CUSTOMER_AUDIO_ROLE` | Customer | Microphone; camera disabled |
| `KPFJ_100MS_PANDIT_AUDIO_ROLE` | Assigned Pandit | Microphone; camera disabled |

For all four roles:
- Disable recording and transcription.
- Disable 100ms built-in chat; the platform's own moderated chat is the supported text channel.
- Do not grant room-management privileges to participant roles.
- Restrict role permissions to what the consultation requires.
- Verify audio-only roles cannot publish camera video.

The API requests `region: "in"` when creating a room. Verify actual media-region behavior in the workspace and provider dashboard; do not infer residency solely from this request.

## 3. Configure the webhook

1. In the 100ms Dashboard, configure a webhook URL:
   `https://<KPFJ_API_HOST>/api/v1/webhooks/100ms`
2. Configure the custom header name exactly as `x-kpfj-webhook-secret`.
3. Generate a high-entropy secret in a password manager or approved secrets manager.
4. Store the same secret in the API runtime as `KPFJ_100MS_WEBHOOK_SECRET`.
5. Confirm the provider sends the custom header and that a valid callback receives HTTP 200.
6. Confirm an incorrect/missing secret receives an authorization failure.

Never paste secrets into chat, source code, issue comments, screenshots, or browser/mobile environment variables. Do not use the 100ms app secret as the webhook secret.

## 4. Configure API runtime secrets

Set these only in the dedicated Karma Phal Jyotish API development environment:

- `KPFJ_100MS_ACCESS_KEY`
- `KPFJ_100MS_APP_SECRET`
- `KPFJ_100MS_TEMPLATE_ID`
- `KPFJ_100MS_WEBHOOK_SECRET`
- `KPFJ_100MS_CUSTOMER_VIDEO_ROLE`
- `KPFJ_100MS_PANDIT_VIDEO_ROLE`
- `KPFJ_100MS_CUSTOMER_AUDIO_ROLE`
- `KPFJ_100MS_PANDIT_AUDIO_ROLE`

Keep these flags disabled until the sandbox test plan is ready:
- `KPFJ_100MS_CALLS_ENABLED=false`
- `CONSULTATION_BILLING_WORKER_ENABLED=false`

The provider service fails closed unless calls are explicitly enabled and the access key, app secret, template ID and webhook secret exist. Never set provider secrets in Customer or Pandit frontend/mobile environments.

## 5. Prepare test accounts and data

Use two controlled test accounts:
- One customer account with a verified test login.
- One Pandit account that is verified, active, and assigned to a test consultation service.

Prepare separate test bookings for:
- Video mode with a configured `per_minute` coin rate.
- Audio mode with a configured `per_minute` coin rate.
- Chat-only mode.

Use sandbox-only coin packages/rates and test balances. Do not use real customer funds. Record the booking IDs and expected rate snapshots without recording credentials or tokens.

## 6. Required end-to-end tests

Run these in order and record evidence (timestamps, booking/session IDs, response status and sanitized logs only):

1. **Configuration gate:** with calls disabled, join-token requests fail closed and no room is created.
2. **Missing secret gate:** with webhook secret absent, join-token requests fail closed and no provider request is made.
3. **Customer authorization:** the booking owner can obtain a video/audio token; a different customer cannot.
4. **Pandit authorization:** only the assigned active Pandit can obtain a token; another Pandit cannot.
5. **Chat-only guard:** chat-only booking cannot provision a media room or obtain a media token.
6. **Room provisioning:** first authorized join creates one India-region room; the second participant reuses that room.
7. **Token lifetime:** decode a test token locally and verify its `exp - iat` is exactly 900 seconds. Do not publish the token.
8. **Media permissions:** video roles can use camera/microphone; audio roles cannot publish camera.
9. **Built-in chat/recording:** verify both are disabled in the template; platform chat remains separate.
10. **Webhook authentication:** invalid secret is rejected; valid provider callbacks are accepted.
11. **Webhook idempotency:** replay the same provider event ID and verify no duplicate state transition.
12. **Participant presence:** peer join/leave updates presence. A single peer leave must not by itself close the consultation.
13. **Definitive session end:** `session.close.success` or `room.end.success` ends the active session and completes the in-progress booking.
14. **Wallet exhaustion:** with billing worker enabled only in sandbox, exhaust the wallet and verify the DB session stops, the outbox event is created, the provider room is ended and locked, and further join-token requests fail.
15. **Retry behavior:** simulate a provider end-room failure and verify retry/backoff; verify a provider 404 is reconciled as already inactive.
16. **Reconnect:** after a temporary network loss, verify the same active session can rejoin with a fresh 15-minute token; after a definitive end or balance exhaustion, rejoin must be denied.
17. **Browser/device checks:** test supported desktop/mobile browsers, microphone/camera permission denial, device switching and two real test devices.
18. **No sensitive leakage:** confirm app secret, webhook secret, room-management token and other participant's private contact details never appear in browser responses, logs, or UI.

Do not use a manual DB status change as a substitute for provider webhook verification.

## 7. Disconnect/reconnect billing policy — decision required

The current implementation treats an individual `peer.leave.success` as presence information only; it does not end the consultation or pause billing. This avoids accidentally terminating a call when one participant briefly reconnects, but it also means an abandoned active session may continue to accrue minute charges until the session/room is definitively closed or wallet exhaustion stops it.

Before enabling paid consultations, the product owner must approve:
- How long a participant may reconnect after disconnect (grace period).
- Whether billing continues or pauses during that grace period.
- What happens if the customer disconnects versus the Pandit disconnects.
- Whether the other participant may wait, end the session, or request support.
- Whether an unexpected provider/network outage triggers a refund or credit adjustment.

Do not silently choose these financial rules in code. They must be implemented, tested and reflected in customer/Pandit notices and the coin ledger before production.

## 8. Go-live gate

Do not enable production calls or billing until:
- All sandbox tests above pass.
- Reconnect/disconnect billing policy is approved and implemented.
- Webhook delivery, signature/header security, retries and reconciliation are verified.
- Coin debit, one-minute warning, zero-balance chat/media enforcement and refunds are tested end to end.
- Monitoring and operator alerts exist for failed billing cycles, undelivered events and webhook failures.
- Merchant/payment operations, privacy notice, customer terms and support escalation are ready.
- Production credentials are stored in the approved secrets manager and reviewed by the project owner.

PR #1 remains subject to explicit review/merge approval. This runbook does not authorize merge or deployment.
