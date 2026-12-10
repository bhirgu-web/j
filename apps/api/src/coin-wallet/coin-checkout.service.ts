import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { parseInrAmountToPaise } from "./inr-amount";
import { CoinWalletService } from "./coin-wallet.service";

type CheckoutOrder = {
  id: string;
  order_number: string;
  customer_id: string;
  coin_amount: string;
  amount_paise: string;
  currency: string;
  status: string;
};

type CashfreeOrderResponse = {
  order_id?: string;
  cf_order_id?: string;
  payment_session_id?: string;
  order_status?: string;
};

@Injectable()
export class CoinCheckoutService {
  constructor(
    private readonly database: DatabaseService,
    private readonly wallet: CoinWalletService,
  ) {}

  private cashfreeConfig() {
    const clientId = process.env.CASHFREE_CLIENT_ID;
    const clientSecret = process.env.CASHFREE_CLIENT_SECRET;
    const environment = process.env.CASHFREE_ENVIRONMENT ?? "sandbox";
    const apiVersion = process.env.CASHFREE_API_VERSION ?? "2025-01-01";
    if (!clientId || !clientSecret || !["sandbox", "production"].includes(environment)) {
      throw new ServiceUnavailableException("Cashfree checkout is not configured for this environment.");
    }
    return {
      clientId,
      clientSecret,
      apiVersion,
      baseUrl: environment === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg",
    };
  }

  private validSignature(rawBody: Buffer, timestamp: string, signature: string, secret: string) {
    if (!timestamp || !signature || !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) return false;
    const expected = createHmac("sha256", secret).update(timestamp + rawBody.toString("utf8")).digest();
    let received: Buffer;
    try {
      received = Buffer.from(signature, "base64");
    } catch {
      return false;
    }
    return received.length === expected.length && timingSafeEqual(received, expected);
  }

  async createCashfreeCheckout(customerId: string, purchaseOrderId: string, idempotencyKey: string) {
    if (!idempotencyKey || idempotencyKey.length > 200) {
      throw new BadRequestException("A valid Idempotency-Key header is required.");
    }
    const config = this.cashfreeConfig();
    const client = await this.database.getPool().connect();
    let paymentId: string;
    let attemptId: string;
    let order: CheckoutOrder;
    let customer: { display_name: string; phone_e164: string | null; email: string | null };
    const internalOrderId = `KPFJ-${randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`;

    try {
      await client.query("BEGIN");
      const findReplay = async () => {
        const prior = await client.query<{
          id: string;
          customer_id: string;
          coin_purchase_order_id: string | null;
          amount_paise: string;
          status: string;
          attempt_status: string | null;
          provider_order_id: string | null;
          payment_session_id: string | null;
        }>(
          `SELECT p.id,p.customer_id,p.coin_purchase_order_id,p.amount_paise,p.status,
                  pa.status AS attempt_status,pa.provider_order_id,
                  pa.response_metadata->>'paymentSessionId' AS payment_session_id
           FROM payments p
           LEFT JOIN payment_attempts pa ON pa.payment_id=p.id AND pa.provider='cashfree'
           WHERE p.idempotency_key=$1
           FOR UPDATE OF p`,
          [idempotencyKey],
        );
        const existing = prior.rows[0];
        if (!existing) return null;
        if (existing.customer_id !== customerId || existing.coin_purchase_order_id !== purchaseOrderId) {
          throw new ConflictException("Idempotency key was already used for a different payment.");
        }
        if (existing.status === "pending" && existing.attempt_status === "pending" && existing.payment_session_id) {
          return {
            paymentId: existing.id,
            purchaseOrderId,
            provider: "cashfree" as const,
            environment: process.env.CASHFREE_ENVIRONMENT ?? "sandbox",
            paymentSessionId: existing.payment_session_id,
            orderId: existing.provider_order_id,
            amountPaise: Number(existing.amount_paise),
            currency: "INR" as const,
            status: "pending" as const,
          };
        }
        throw new ConflictException("This payment attempt is not safely replayable. Reconciliation is required before retrying.");
      };
      const firstReplay = await findReplay();
      if (firstReplay) {
        await client.query("COMMIT");
        return firstReplay;
      }

      const orderResult = await client.query<CheckoutOrder>(
        `SELECT id,order_number,customer_id,coin_amount,amount_paise,currency,status
         FROM coin_purchase_orders WHERE id=$1 AND customer_id=$2 FOR UPDATE`,
        [purchaseOrderId, customerId],
      );
      order = orderResult.rows[0];
      if (!order) throw new ConflictException("Wallet purchase order was not found.");
      if (order.status !== "pending") throw new ConflictException("Only a pending wallet purchase can be paid.");

      // Recheck after locking the purchase order: concurrent requests with the same
      // key may both have observed no payment before either acquired this lock.
      const concurrentReplay = await findReplay();
      if (concurrentReplay) {
        await client.query("COMMIT");
        return concurrentReplay;
      }

      const customerResult = await client.query<{ display_name: string; phone_e164: string | null; email: string | null }>(
        "SELECT display_name,phone_e164,email FROM users WHERE id=$1",
        [customerId],
      );
      customer = customerResult.rows[0];
      if (!customer?.phone_e164) {
        throw new BadRequestException("A verified customer mobile number is required for payment.");
      }

      const paymentResult = await client.query<{ id: string }>(
        `INSERT INTO payments
          (booking_id,customer_id,amount_paise,currency,status,idempotency_key,purpose,coin_purchase_order_id)
         VALUES(NULL,$1,$2,$3,'created',$4,'coin_purchase',$5)
         RETURNING id`,
        [customerId, order.amount_paise, order.currency, idempotencyKey, order.id],
      );
      paymentId = paymentResult.rows[0].id;
      const attemptResult = await client.query<{ id: string }>(
        `INSERT INTO payment_attempts
          (payment_id,provider,provider_order_id,status,idempotency_key,request_metadata)
         VALUES($1,'cashfree',$2,'created',$3,$4::jsonb)
         RETURNING id`,
        [paymentId, internalOrderId, `cf-${idempotencyKey}`, JSON.stringify({ purpose: "coin_purchase", purchaseOrderId: order.id })],
      );
      attemptId = attemptResult.rows[0].id;
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    const publicApiUrl = process.env.PUBLIC_API_URL?.replace(/\/$/, "");
    const publicWebUrl = process.env.PUBLIC_WEB_URL?.replace(/\/$/, "");
    const requestBody = {
      order_id: internalOrderId,
      order_amount: Number(order.amount_paise) / 100,
      order_currency: "INR",
      customer_details: {
        customer_id: customerId,
        customer_name: customer.display_name,
        customer_phone: customer.phone_e164.replace(/^\+91/, ""),
        ...(customer.email ? { customer_email: customer.email } : {}),
      },
      ...((publicApiUrl || publicWebUrl) ? { order_meta: { ...(publicApiUrl ? { notify_url: `${publicApiUrl}/api/v1/webhooks/cashfree` } : {}), ...(publicWebUrl ? { return_url: `${publicWebUrl}/wallet?order_id={order_id}` } : {}) } } : {}),
      order_note: `Consultation coins ${order.order_number}`,
    };

    let response: Response;
    let responseBody: CashfreeOrderResponse & { message?: string };
    try {
      response = await fetch(`${config.baseUrl}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": config.clientId,
          "x-client-secret": config.clientSecret,
          "x-api-version": config.apiVersion,
          "x-idempotency-key": `kpfj-${paymentId}`,
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(15000),
      });
      responseBody = await response.json() as CashfreeOrderResponse & { message?: string };
    } catch {
      await this.markNeedsReconciliation(paymentId, attemptId, "cashfree_request_outcome_unknown");
      throw new ServiceUnavailableException("Payment status is being reconciled. Do not retry or pay again yet.");
    }

    if (!response.ok) {
      if (response.status >= 500) {
        await this.markNeedsReconciliation(paymentId, attemptId, "cashfree_provider_error");
        throw new ServiceUnavailableException("Payment provider response is uncertain. Reconciliation is required before another attempt.");
      }
      await this.database.query(
        "UPDATE payment_attempts SET status='failed',failure_kind='validation',response_metadata=$1::jsonb,completed_at=now() WHERE id=$2",
        [JSON.stringify({ httpStatus: response.status, message: responseBody?.message ?? "Cashfree rejected the order" }), attemptId],
      );
      await this.database.query("UPDATE payments SET status='failed',updated_at=now() WHERE id=$1", [paymentId]);
      await this.database.query("UPDATE coin_purchase_orders SET status='failed',updated_at=now() WHERE id=$1", [purchaseOrderId]);
      throw new BadRequestException("Payment provider could not create this checkout.");
    }

    if (!responseBody.payment_session_id || responseBody.order_id !== internalOrderId) {
      await this.markNeedsReconciliation(paymentId, attemptId, "cashfree_invalid_create_order_response");
      throw new ServiceUnavailableException("Payment provider response requires reconciliation.");
    }

    await this.database.query(
      `UPDATE payment_attempts
       SET status='pending',response_metadata=$1::jsonb
       WHERE id=$2 AND payment_id=$3`,
      [JSON.stringify({ paymentSessionId: responseBody.payment_session_id, cfOrderId: responseBody.cf_order_id ?? null }), attemptId, paymentId],
    );
    await this.database.query("UPDATE payments SET status='pending',updated_at=now() WHERE id=$1", [paymentId]);

    return {
      paymentId,
      purchaseOrderId,
      provider: "cashfree",
      environment: process.env.CASHFREE_ENVIRONMENT ?? "sandbox",
      paymentSessionId: responseBody.payment_session_id,
      orderId: internalOrderId,
      amountPaise: Number(order.amount_paise),
      currency: "INR",
      status: "pending",
    };
  }

  private async markNeedsReconciliation(paymentId: string, attemptId: string, reason: string) {
    await this.database.query(
      "UPDATE payment_attempts SET status='needs_reconciliation',response_metadata=$1::jsonb WHERE id=$2 AND payment_id=$3",
      [JSON.stringify({ reconciliationReason: reason }), attemptId, paymentId],
    );
    await this.database.query(
      "UPDATE payments SET status='needs_reconciliation',updated_at=now() WHERE id=$1",
      [paymentId],
    );
  }

  /** Reconciles an uncertain or delayed Cashfree top-up using the provider's
   * server-side list of payments for the known order. Browser redirects are never trusted.
   */
  async reconcileCashfreePurchase(customerId: string, purchaseOrderId: string) {
    const config = this.cashfreeConfig();
    const lookup = await this.database.query<{
      purchase_id: string; purchase_status: string; customer_id: string;
      payment_id: string | null; payment_status: string | null; amount_paise: string;
      attempt_id: string | null; attempt_status: string | null; provider_order_id: string | null;
      provider_payment_id: string | null;
    }>(
      `SELECT o.id AS purchase_id,o.status AS purchase_status,o.customer_id,o.amount_paise,
              p.id AS payment_id,p.status AS payment_status,
              pa.id AS attempt_id,pa.status AS attempt_status,pa.provider_order_id,pa.provider_payment_id
       FROM coin_purchase_orders o
       LEFT JOIN payments p ON p.coin_purchase_order_id=o.id AND p.purpose='coin_purchase'
       LEFT JOIN LATERAL (
         SELECT id,status,provider_order_id,provider_payment_id
         FROM payment_attempts WHERE payment_id=p.id AND provider='cashfree'
         ORDER BY created_at DESC LIMIT 1
       ) pa ON true
       WHERE o.id=$1 AND o.customer_id=$2`,
      [purchaseOrderId, customerId],
    );
    const row = lookup.rows[0];
    if (!row) throw new ConflictException("Wallet purchase order was not found.");
    if (row.payment_status === "captured" && row.payment_id) {
      const credited = await this.wallet.creditCapturedPurchase({
        customerId, purchaseOrderId, paymentId: row.payment_id,
        idempotencyKey: `cashfree-purchase-credit-${row.payment_id}`,
      });
      return { purchaseOrderId, status: "paid", credited: true, balanceAfter: credited.balanceAfter };
    }
    if (!row.payment_id || !row.attempt_id || !row.provider_order_id) {
      return { purchaseOrderId, status: row.purchase_status, credited: false, actionRequired: false };
    }
    if (row.purchase_status === "paid") {
      return { purchaseOrderId, status: "paid", credited: true, actionRequired: false };
    }

    let response: Response;
    try {
      response = await fetch(`${config.baseUrl}/orders/${encodeURIComponent(row.provider_order_id)}/payments`, {
        headers: {
          "x-client-id": config.clientId,
          "x-client-secret": config.clientSecret,
          "x-api-version": config.apiVersion,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ServiceUnavailableException("Cashfree status is temporarily unavailable; do not pay again.");
    }
    if (!response.ok) {
      throw new ServiceUnavailableException("Cashfree status could not be confirmed; do not pay again.");
    }
    const providerPayments = await response.json() as Array<{
      cf_payment_id?: number | string; payment_status?: string;
      payment_amount?: number; payment_currency?: string;
    }>;
    if (!Array.isArray(providerPayments)) {
      throw new ServiceUnavailableException("Cashfree returned an unreadable payment status.");
    }

    const successfulPayments = providerPayments.filter((payment) => payment.payment_status === "SUCCESS");
    if (successfulPayments.length > 1) {
      throw new ConflictException("Multiple successful Cashfree payments require manual duplicate-payment review.");
    }
    const success = successfulPayments[0];
    if (success) {
      if (
        success.payment_currency !== "INR" ||
        String(parseInrAmountToPaise(success.payment_amount)) !== String(row.amount_paise) ||
        success.cf_payment_id === undefined
      ) throw new ConflictException("Cashfree successful payment does not match this wallet order.");
      const client = await this.database.getPool().connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT id FROM payment_attempts WHERE id=$1 FOR UPDATE", [row.attempt_id]);
        const lockedPayment = await client.query<{ id: string; status: string }>(
          "SELECT id,status FROM payments WHERE id=$1 FOR UPDATE", [row.payment_id],
        );
        if (!lockedPayment.rows[0]) throw new ConflictException("Payment record no longer exists.");
        if (lockedPayment.rows[0].status !== "captured") {
          await client.query(
            "UPDATE payment_attempts SET status='captured',provider_payment_id=$1,completed_at=now() WHERE id=$2",
            [String(success.cf_payment_id), row.attempt_id],
          );
          await client.query(
            "UPDATE payments SET status='captured',captured_at=now(),updated_at=now() WHERE id=$1",
            [row.payment_id],
          );
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
      const credited = await this.wallet.creditCapturedPurchase({
        customerId, purchaseOrderId, paymentId: row.payment_id,
        idempotencyKey: `cashfree-purchase-credit-${row.payment_id}`,
      });
      return { purchaseOrderId, status: "paid", credited: true, balanceAfter: credited.balanceAfter };
    }

    const hasPending = providerPayments.some((payment) =>
      payment.payment_status === "PENDING" || payment.payment_status === "AUTHORIZED",
    );
    if (hasPending || providerPayments.length === 0) {
      return {
        purchaseOrderId, status: "needs_reconciliation", credited: false,
        actionRequired: true,
      };
    }

    const allConclusiveFailures = providerPayments.every((payment) =>
      payment.payment_status === "FAILED" || payment.payment_status === "USER_DROPPED",
    );
    if (!allConclusiveFailures) {
      return {
        purchaseOrderId, status: "needs_reconciliation", credited: false,
        actionRequired: true,
      };
    }

    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT id FROM payment_attempts WHERE id=$1 FOR UPDATE", [row.attempt_id]);
      await client.query(
        "UPDATE payment_attempts SET status='failed',failure_kind='other',completed_at=now() WHERE id=$1 AND status <> 'captured'",
        [row.attempt_id],
      );
      await client.query(
        "UPDATE payments SET status='failed',updated_at=now() WHERE id=$1 AND status <> 'captured'",
        [row.payment_id],
      );
      await client.query(
        "UPDATE coin_purchase_orders SET status='failed',updated_at=now() WHERE id=$1 AND status='pending'",
        [purchaseOrderId],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return { purchaseOrderId, status: "failed", credited: false, actionRequired: false };
  }

  async handleCashfreeWebhook(input: { rawBody: Buffer; signature: string; timestamp: string }) {
    const config = this.cashfreeConfig();
    const webhookSecret = process.env.CASHFREE_WEBHOOK_SECRET;
    if (!webhookSecret) throw new ServiceUnavailableException("Cashfree webhook secret is not configured.");
    if (!this.validSignature(input.rawBody, input.timestamp, input.signature, webhookSecret)) {
      throw new BadRequestException("Invalid Cashfree webhook signature.");
    }

    let payload: {
      type?: string;
      data?: {
        order?: { order_id?: string; order_amount?: number; order_currency?: string };
        payment?: { cf_payment_id?: string | number; payment_status?: string; payment_amount?: number; payment_currency?: string };
      };
      event_time?: string;
    };
    try {
      payload = JSON.parse(input.rawBody.toString("utf8"));
    } catch {
      throw new BadRequestException("Invalid Cashfree webhook payload.");
    }

    const orderId = payload.data?.order?.order_id;
    const cfPaymentId = String(payload.data?.payment?.cf_payment_id ?? "");
    const paymentStatus = payload.data?.payment?.payment_status;
    if (!orderId || !cfPaymentId || !paymentStatus) {
      throw new BadRequestException("Cashfree webhook is missing payment identifiers.");
    }
    const eventId = `${cfPaymentId}:${paymentStatus}`;
    const eventPayloadHash = createHash("sha256").update(input.rawBody).digest("hex");

    const inbox = await this.database.query<{ id: string; processing_status: string; payload_sha256: string }>(
      `INSERT INTO payment_webhook_events(provider,provider_event_id,payload_sha256,payload)
       VALUES('cashfree',$1,$2,$3::jsonb)
       ON CONFLICT(provider,provider_event_id) DO NOTHING
       RETURNING id,processing_status`,
      [eventId, eventPayloadHash, input.rawBody.toString("utf8")],
    );
    let event = inbox.rows[0];
    if (!event) {
      const existing = await this.database.query<{ id: string; processing_status: string; payload_sha256: string }>(
        "SELECT id,processing_status,payload_sha256 FROM payment_webhook_events WHERE provider='cashfree' AND provider_event_id=$1",
        [eventId],
      );
      event = existing.rows[0];
      if (!event || event.payload_sha256 !== eventPayloadHash) {
        throw new ConflictException("Conflicting duplicate Cashfree webhook event.");
      }
      if (event.processing_status === "processed") return { received: true, duplicate: true };
    }

    const attemptResult = await this.database.query<{
      id: string; payment_id: string; status: string;
    }>(
      "SELECT id,payment_id,status FROM payment_attempts WHERE provider='cashfree' AND provider_order_id=$1",
      [orderId],
    );
    const attempt = attemptResult.rows[0];
    if (!attempt) throw new ConflictException("Cashfree order is not associated with a known payment.");

    if (paymentStatus !== "SUCCESS") {
      if (paymentStatus === "FAILED") {
        await this.database.query(
          "UPDATE payment_attempts SET status='failed',failure_kind='other',provider_payment_id=$1,completed_at=now() WHERE id=$2 AND status <> 'captured'",
          [cfPaymentId, attempt.id],
        );
        await this.database.query(
          "UPDATE payments SET status='failed',updated_at=now() WHERE id=$1 AND status <> 'captured'",
          [attempt.payment_id],
        );
      }
      await this.database.query(
        "UPDATE payment_webhook_events SET processing_status='processed',processed_at=now() WHERE id=$1",
        [event.id],
      );
      return { received: true, paymentStatus };
    }

    // Confirm the payment against Cashfree's server API before recording capture.
    const verifyResponse = await fetch(`${config.baseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
      headers: {
        "x-client-id": config.clientId,
        "x-client-secret": config.clientSecret,
        "x-api-version": config.apiVersion,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!verifyResponse.ok) throw new ServiceUnavailableException("Cashfree payment confirmation is temporarily unavailable.");
    const verifiedPayments = await verifyResponse.json() as Array<{
      cf_payment_id?: number | string; payment_status?: string; payment_amount?: number; payment_currency?: string;
    }>;
    const verified = Array.isArray(verifiedPayments)
      ? verifiedPayments.find((payment) => String(payment.cf_payment_id) === cfPaymentId)
      : undefined;
    if (!verified || verified.payment_status !== "SUCCESS" || verified.payment_currency !== "INR") {
      throw new ConflictException("Cashfree payment could not be verified as successful.");
    }

    const client = await this.database.getPool().connect();
    let payment: { id: string; customer_id: string; coin_purchase_order_id: string; amount_paise: string; status: string };
    try {
      await client.query("BEGIN");
      const locked = await client.query<{
        id: string; payment_id: string; provider_order_id: string | null;
      }>(
        "SELECT id,payment_id,provider_order_id FROM payment_attempts WHERE id=$1 FOR UPDATE",
        [attempt.id],
      );
      if (!locked.rows[0] || locked.rows[0].provider_order_id !== orderId) {
        throw new ConflictException("Payment attempt changed during webhook processing.");
      }
      const paymentResult = await client.query<{
        id: string; customer_id: string; coin_purchase_order_id: string; amount_paise: string; status: string;
      }>(
        "SELECT id,customer_id,coin_purchase_order_id,amount_paise,status FROM payments WHERE id=$1 FOR UPDATE",
        [attempt.payment_id],
      );
      payment = paymentResult.rows[0] as typeof payment;
      if (!payment?.coin_purchase_order_id) throw new ConflictException("This payment is not a wallet top-up.");
      const orderResult = await client.query<{ amount_paise: string; currency: string }>(
        "SELECT amount_paise,currency FROM coin_purchase_orders WHERE id=$1 FOR UPDATE",
        [payment.coin_purchase_order_id],
      );
      const purchase = orderResult.rows[0];
      if (
        !purchase || purchase.currency !== "INR" || purchase.amount_paise !== payment.amount_paise ||
        String(parseInrAmountToPaise(verified.payment_amount)) !== String(payment.amount_paise)
      ) throw new ConflictException("Verified Cashfree amount does not match the wallet purchase.");
      if (payment.status !== "captured") {
        await client.query(
          "UPDATE payment_attempts SET status='captured',provider_payment_id=$1,completed_at=now() WHERE id=$2",
          [cfPaymentId, attempt.id],
        );
        await client.query("UPDATE payments SET status='captured',captured_at=now(),updated_at=now() WHERE id=$1", [payment.id]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    await this.wallet.creditCapturedPurchase({
      customerId: payment.customer_id,
      purchaseOrderId: payment.coin_purchase_order_id,
      paymentId: payment.id,
      idempotencyKey: `cashfree-purchase-credit-${payment.id}`,
    });
    await this.database.query(
      "UPDATE payment_webhook_events SET processing_status='processed',processed_at=now() WHERE id=$1",
      [event.id],
    );
    return { received: true, paymentStatus: "SUCCESS", credited: true };
  }
}
