# Refund Sandbox E2E Runbook — Karma Phal Jyotish

## Safety gates

- Run only against a dedicated non-production deployment and a disposable/test database.
- Use Cashfree Sandbox credentials and Razorpay Test keys only. Never paste keys or webhook secrets into GitHub, issue comments, chat, test fixtures, logs or screenshots.
- Confirm the configured provider payment and captured attempt belong to the test merchant account and are marked captured by server-side verification.
- Use a small test amount and a dedicated test customer/payment. Do not create a real-money refund.
- Set `CASHFREE_ENVIRONMENT=sandbox`, `KPFJ_REFUND_LIVE_ENABLED=false`, and only in the isolated test deployment set `KPFJ_REFUND_EXECUTION_ENABLED=true`.
- Do not enable either flag in production as part of this runbook. Keep all production refund gates disabled.
- Do not use production customer, payment, booking or wallet records.

## Required environment (sandbox deployment only)

### Cashfree
- `CASHFREE_CLIENT_ID`: Sandbox app ID.
- `CASHFREE_CLIENT_SECRET`: Sandbox secret.
- `CASHFREE_ENVIRONMENT=sandbox`.
- `CASHFREE_API_VERSION`: API version supported by the merchant sandbox account.
- `CASHFREE_WEBHOOK_SECRET`: the matching webhook signing secret configured for the sandbox webhook endpoint.
- Configure the sandbox callback URL as `https://<sandbox-api-host>/api/v1/webhooks/cashfree-refunds`.

### Razorpay
- `RAZORPAY_KEY_ID`: Test key beginning with `rzp_test_`.
- `RAZORPAY_KEY_SECRET`: Test secret.
- `RAZORPAY_WEBHOOK_SECRET`: dedicated test webhook secret.
- Configure the test webhook URL as `https://<sandbox-api-host>/api/v1/webhooks/razorpay-refunds` and subscribe to `refund.created`, `refund.processed`, and `refund.failed`.

Do not use the same webhook secret for unrelated providers or environments.

## Test prerequisites

For each provider, create a successful test payment in that provider's sandbox and let the application verify it as captured. Record only the non-secret test identifiers:
- internal payment UUID;
- captured payment-attempt UUID;
- provider order ID;
- provider payment ID;
- captured INR amount in paise.

Create an approved exceptional-consultation-refund case using the normal customer/Admin/Super Admin review flow. Ensure its payment, attempt, order/payment IDs, approved amount and provider match the captured sandbox payment. Use a separate case/payment for each provider.

## Cashfree test sequence

1. Verify the test payment is captured through Cashfree server-side reconciliation/webhook.
2. Verify the refund case is approved by Super Admin and the approved amount is within the captured/unreserved amount.
3. Execute once from Super Admin UI/API. Confirm the request is sent to `https://sandbox.cashfree.com/pg/orders/{order_id}/refunds` and uses the same original Cashfree order.
4. Confirm the merchant refund reference is the stored stable reference and the returned amount, currency, order ID, refund ID and Cashfree payment ID match the immutable local record.
5. Confirm a pending response remains pending and a timeout/ambiguous response becomes `needs_reconciliation`; never create a second refund intent.
6. Reconcile through Cashfree GET refund endpoint. Confirm a terminal provider state updates the local refund state.
7. Deliver the real sandbox refund webhook. Confirm raw-body signature verification, original payment/order and amount checks, durable event receipt and idempotent duplicate handling.
8. Replay a duplicate event and deliver a delayed pending event after a final event. The duplicate must not double-process and a final state must not regress.

## Razorpay test sequence

1. Verify a test payment is captured and store the original Razorpay payment ID.
2. Verify the refund case is approved by Super Admin with an amount within the captured/unreserved balance.
3. Execute once. Confirm the request is sent to `/v1/payments/{original_payment_id}/refund`, uses integer paise and the stable `X-Refund-Idempotency` key.
4. Confirm the response's payment ID, INR currency, exact paise amount and refund ID match the local immutable lineage.
5. Confirm pending remains pending; timeout/unknown response becomes `needs_reconciliation` and reconciliation only fetches the original payment's refunds rather than issuing another create request.
6. Deliver `refund.created`, `refund.processed` and `refund.failed` webhook fixtures from the provider's test environment. Confirm HMAC verification, event deduplication and monotonic final states.

## Required negative and concurrency checks

- Invalid/missing signature: rejected before financial state mutation.
- Wrong provider, order ID, payment ID, currency or amount: rejected and kept for reconciliation.
- Duplicate webhook: no duplicate financial update.
- Out-of-order webhook: final status cannot be downgraded.
- Provider timeout, 5xx or malformed response: reservation remains active in `needs_reconciliation`.
- Two concurrent execute requests: one stable refund intent only; verify provider idempotency prevents a second refund.
- Refund reservation total (created + pending + needs-reconciliation + processed) never exceeds verified captured amount.
- Original Cashfree payment never calls Razorpay; original Razorpay payment never calls Cashfree.
- Failed/declined/cancelled original payments cannot enter the refund flow.
- No production endpoint, key, database or real customer is touched.

## Acceptance evidence

Attach to the PR (redacted; no secrets or personal/payment-instrument data):
- CI run links and test results;
- provider sandbox refund ID and status;
- internal refund record ID and status;
- evidence of original provider/order/payment match;
- webhook delivery ID, signature verification result and duplicate replay result;
- reconciliation result and captured/reserved/refunded paise totals.

A provider's `SUCCESS`/`processed` state means the provider reports processing completed; it is not proof that the customer's bank statement has credited the amount. Do not claim customer receipt without authoritative confirmation.

## Current limitations

- The repository's automated tests mock provider HTTP responses; they are not live provider sandbox E2E tests.
- A real sandbox run still requires merchant sandbox credentials, test payments, callback configuration and received provider webhook deliveries.
- Cashfree's refund response examples may be represented as either a single refund entity or a one-item collection; code normalizes only one exact matching merchant refund ID.
- Validate the precise Cashfree refund webhook event name and payload against the merchant's current Cashfree dashboard/documentation and an actual sandbox delivery before accepting it as production-ready.
- No production migration, deployment, live credential, live refund or production gate change is authorized by this runbook.
