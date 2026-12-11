import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { parseInrAmountToPaise } from "./inr-amount";
import { InrWalletService } from "./inr-wallet.service";

@Injectable()
export class InrWalletCheckoutService {
  constructor(private readonly db: DatabaseService, private readonly wallet: InrWalletService) {}

  private config() {
    const clientId = process.env.CASHFREE_CLIENT_ID;
    const clientSecret = process.env.CASHFREE_CLIENT_SECRET;
    const environment = process.env.CASHFREE_ENVIRONMENT ?? "sandbox";
    const apiVersion = process.env.CASHFREE_API_VERSION ?? "2025-01-01";
    if (!clientId || !clientSecret || !["sandbox", "production"].includes(environment)) {
      throw new ServiceUnavailableException("Cashfree INR Wallet checkout is not configured.");
    }
    return { clientId, clientSecret, environment, apiVersion,
      baseUrl: environment === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg" };
  }

  private signatureValid(raw: Buffer, timestamp: string, signature: string, secret: string) {
    if (!timestamp || !signature || !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) return false;
    const expected = createHmac("sha256", secret).update(timestamp + raw.toString("utf8")).digest();
    const received = Buffer.from(signature, "base64");
    return received.length === expected.length && timingSafeEqual(received, expected);
  }

  async createCheckout(customerId: string, topupOrderId: string) {
    const cfg = this.config();
    const client = await this.db.getPool().connect();
    let paymentId = "", attemptId = "", providerOrderId = "";
    let order: { id: string; order_number: string; customer_id: string; amount_paise: string; currency: string; status: string };
    let customer: { display_name: string; phone_e164: string | null; email: string | null };
    try {
      await client.query("BEGIN");
      const found = await client.query<typeof order>(
        "SELECT id,order_number,customer_id,amount_paise,currency,status FROM wallet_topup_orders WHERE id=$1 AND customer_id=$2 FOR UPDATE",
        [topupOrderId, customerId]);
      order = found.rows[0];
      if (!order) throw new ConflictException("INR Wallet recharge order was not found.");
      if (order.currency !== "INR") throw new ConflictException("Recharge currency must be INR.");
      const prior = await client.query<{ id: string; status: string; attempt_status: string | null; provider_order_id: string | null; session_id: string | null }>(
        `SELECT p.id,p.status,a.status AS attempt_status,a.provider_order_id,a.response_metadata->>'paymentSessionId' AS session_id
         FROM payments p LEFT JOIN LATERAL
         (SELECT status,provider_order_id,response_metadata FROM payment_attempts WHERE payment_id=p.id AND provider='cashfree' ORDER BY created_at DESC LIMIT 1) a ON true
         WHERE p.wallet_topup_order_id=$1 FOR UPDATE OF p`, [topupOrderId]);
      if (prior.rows[0]) {
        const p = prior.rows[0];
        if (p.status === "captured") { await client.query("COMMIT"); return { paymentId:p.id,topupOrderId,status:"captured",alreadyPaid:true }; }
        if (p.status === "pending" && p.attempt_status === "pending" && p.provider_order_id && p.session_id) {
          await client.query("COMMIT");
          return { paymentId:p.id,topupOrderId,provider:"cashfree",environment:cfg.environment,orderId:p.provider_order_id,
            paymentSessionId:p.session_id,amountPaise:Number(order.amount_paise),currency:"INR",status:"pending",duplicate:true };
        }
        throw new ConflictException("An earlier payment attempt must be reconciled before retrying.");
      }
      if (order.status !== "pending") throw new ConflictException("Only a pending recharge can be paid.");
      const c = await client.query<{display_name:string;phone_e164:string|null;email:string|null}>(
        "SELECT display_name,phone_e164,email FROM users WHERE id=$1",[customerId]);
      customer = c.rows[0];
      if (!customer?.phone_e164) throw new BadRequestException("A verified customer mobile number is required.");
      providerOrderId = `KPFJ-INR-${randomUUID().replace(/-/g,"").slice(0,18).toUpperCase()}`;
      const p = await client.query<{id:string}>(
        `INSERT INTO payments(booking_id,customer_id,amount_paise,currency,status,idempotency_key,purpose,wallet_topup_order_id)
         VALUES(NULL,$1,$2,'INR','created',$3,'wallet_topup',$4) RETURNING id`,
        [customerId,order.amount_paise,`inr-wallet-topup:${order.id}`,order.id]);
      paymentId = p.rows[0].id;
      const a = await client.query<{id:string}>(
        `INSERT INTO payment_attempts(payment_id,provider,provider_order_id,status,idempotency_key,request_metadata)
         VALUES($1,'cashfree',$2,'created',$3,$4::jsonb) RETURNING id`,
        [paymentId,providerOrderId,`cashfree-inr-${paymentId}`,JSON.stringify({purpose:"wallet_topup",topupOrderId:order.id})]);
      attemptId = a.rows[0].id;
      await client.query("COMMIT");
    } catch (e) { await client.query("ROLLBACK"); throw e; }
    finally { client.release(); }

    const api = process.env.PUBLIC_API_URL?.replace(/\/$/,"");
    const web = process.env.PUBLIC_WEB_URL?.replace(/\/$/,"");
    const body = {
      order_id:providerOrderId,order_amount:Number(order.amount_paise)/100,order_currency:"INR",
      customer_details:{customer_id:customerId,customer_name:customer.display_name,
        customer_phone:customer.phone_e164!.replace(/^\+91/,""),...(customer.email?{customer_email:customer.email}:{})},
      ...((api||web)?{order_meta:{...(api?{notify_url:`${api}/api/v1/webhooks/cashfree-inr`}:{}),
        ...(web?{return_url:`${web}/wallet?inr_order_id=${encodeURIComponent(order.id)}`}:{})}}:{}),
      order_note:`INR Wallet recharge ${order.order_number}`
    };
    let response: Response, result: {order_id?:string;payment_session_id?:string;message?:string};
    try {
      response = await fetch(`${cfg.baseUrl}/orders`,{method:"POST",headers:{
        "Content-Type":"application/json","x-client-id":cfg.clientId,"x-client-secret":cfg.clientSecret,
        "x-api-version":cfg.apiVersion,"x-idempotency-key":`kpfj-inr-${paymentId}`},
        body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
      result = await response.json() as typeof result;
    } catch {
      await this.markUncertain(paymentId,attemptId,topupOrderId,"cashfree_request_outcome_unknown");
      throw new ServiceUnavailableException("Payment status is uncertain. Reconciliation is required; do not pay again.");
    }
    if (!response.ok) {
      if (response.status >= 500) {
        await this.markUncertain(paymentId,attemptId,topupOrderId,"cashfree_provider_error");
        throw new ServiceUnavailableException("Cashfree response is uncertain; reconcile before retrying.");
      }
      await this.db.query("UPDATE payment_attempts SET status='failed',failure_kind='other',response_metadata=$1::jsonb,completed_at=now() WHERE id=$2",
        [JSON.stringify(result),attemptId]);
      await this.db.query("UPDATE payments SET status='failed',updated_at=now() WHERE id=$1 AND status<>'captured'",[paymentId]);
      await this.db.query("UPDATE wallet_topup_orders SET status='failed',updated_at=now() WHERE id=$1 AND status='pending'",[topupOrderId]);
      throw new BadRequestException(result.message ?? "Cashfree could not create the recharge payment.");
    }
    if (!result.payment_session_id || !result.order_id || result.order_id !== providerOrderId) {
      await this.markUncertain(paymentId,attemptId,topupOrderId,"cashfree_missing_session_id");
      throw new ServiceUnavailableException("Cashfree response was incomplete; reconciliation is required.");
    }
    await this.db.query("UPDATE payment_attempts SET status='pending',response_metadata=$1::jsonb WHERE id=$2 AND payment_id=$3",
      [JSON.stringify({paymentSessionId:result.payment_session_id}),attemptId,paymentId]);
    await this.db.query("UPDATE payments SET status='pending',updated_at=now() WHERE id=$1 AND status='created'",[paymentId]);
    return {paymentId,topupOrderId,provider:"cashfree",environment:cfg.environment,orderId:result.order_id,
      paymentSessionId:result.payment_session_id,amountPaise:Number(order.amount_paise),amountRupees:Number(order.amount_paise)/100,
      currency:"INR",status:"pending"};
  }

  private async markUncertain(paymentId:string,attemptId:string,orderId:string,reason:string) {
    await this.db.query("UPDATE payment_attempts SET status='needs_reconciliation',response_metadata=$1::jsonb WHERE id=$2 AND payment_id=$3",
      [JSON.stringify({reconciliationReason:reason}),attemptId,paymentId]);
    await this.db.query("UPDATE payments SET status='needs_reconciliation',updated_at=now() WHERE id=$1",[paymentId]);
    await this.db.query("UPDATE wallet_topup_orders SET status='needs_reconciliation',updated_at=now() WHERE id=$1",[orderId]);
  }

  async reconcile(customerId:string, topupOrderId:string) {
    const cfg=this.config();
    const found=await this.db.query<{
      topup_id:string; order_status:string; customer_id:string; amount_paise:string;
      payment_id:string|null; payment_status:string|null; attempt_id:string|null;
      provider_order_id:string|null; provider_payment_id:string|null;
    }>(
      `SELECT o.id AS topup_id,o.status AS order_status,o.customer_id,o.amount_paise,
              p.id AS payment_id,p.status AS payment_status,a.id AS attempt_id,
              a.provider_order_id,a.provider_payment_id
       FROM wallet_topup_orders o
       LEFT JOIN payments p ON p.wallet_topup_order_id=o.id AND p.purpose='wallet_topup'
       LEFT JOIN LATERAL (SELECT id,status,provider_order_id,provider_payment_id
         FROM payment_attempts WHERE payment_id=p.id AND provider='cashfree'
         ORDER BY created_at DESC LIMIT 1) a ON true
       WHERE o.id=$1 AND o.customer_id=$2`,
      [topupOrderId,customerId]);
    const row=found.rows[0];
    if(!row) throw new ConflictException("INR recharge order was not found.");
    if(row.payment_status==="captured"&&row.payment_id) {
      const credit=await this.wallet.creditCapturedTopup({customerId,topupOrderId,paymentId:row.payment_id,
        idempotencyKey:`cashfree-inr-wallet-credit-${row.payment_id}`});
      return {topupOrderId,status:"paid",credited:true,duplicate:credit.duplicate,balanceAfterPaise:credit.balanceAfterPaise};
    }
    if(!row.payment_id||!row.attempt_id||!row.provider_order_id)
      return {topupOrderId,status:row.order_status,credited:false,actionRequired:false};
    const response=await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(row.provider_order_id)}/payments`,{
      headers:{"x-client-id":cfg.clientId,"x-client-secret":cfg.clientSecret,"x-api-version":cfg.apiVersion,Accept:"application/json"},
      signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw new ServiceUnavailableException("Cashfree payment status is unavailable; do not pay again.");
    const payments=await response.json() as Array<{cf_payment_id?:number|string;payment_status?:string;payment_amount?:number;payment_currency?:string}>;
    if(!Array.isArray(payments)) throw new ServiceUnavailableException("Cashfree returned an unreadable payment status.");
    const successful=payments.filter(p=>p.payment_status==="SUCCESS");
    if(successful.length>1) throw new ConflictException("Multiple successful payments require manual duplicate-payment review.");
    const paid=successful[0];
    if(paid) {
      if(paid.payment_currency!=="INR"||!Number.isFinite(Number(paid.payment_amount))||
        String(parseInrAmountToPaise(paid.payment_amount))!==String(row.amount_paise)||paid.cf_payment_id===undefined)
        throw new ConflictException("Cashfree successful payment does not match this INR recharge.");
      const client=await this.db.getPool().connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT id FROM payment_attempts WHERE id=$1 FOR UPDATE",[row.attempt_id]);
        const locked=await client.query<{status:string}>("SELECT status FROM payments WHERE id=$1 FOR UPDATE",[row.payment_id]);
        if(!locked.rows[0]) throw new ConflictException("Payment record no longer exists.");
        if(locked.rows[0].status!=="captured") {
          await client.query("UPDATE payment_attempts SET status='captured',provider_payment_id=$1,completed_at=now() WHERE id=$2",
            [String(paid.cf_payment_id),row.attempt_id]);
          await client.query("UPDATE payments SET status='captured',captured_amount_paise=amount_paise,captured_at=COALESCE(captured_at,now()),updated_at=now() WHERE id=$1",[row.payment_id]);
        }
        await client.query("COMMIT");
      } catch(e) { await client.query("ROLLBACK"); throw e; }
      finally { client.release(); }
      const credit=await this.wallet.creditCapturedTopup({customerId,topupOrderId,paymentId:row.payment_id,
        idempotencyKey:`cashfree-inr-wallet-credit-${row.payment_id}`});
      return {topupOrderId,status:"paid",credited:true,duplicate:credit.duplicate,balanceAfterPaise:credit.balanceAfterPaise};
    }
    const pending=payments.some(p=>p.payment_status==="PENDING"||p.payment_status==="AUTHORIZED");
    if(pending||payments.length===0||!payments.every(p=>p.payment_status==="FAILED"||p.payment_status==="USER_DROPPED"))
      return {topupOrderId,status:"needs_reconciliation",credited:false,actionRequired:true};
    await this.db.query("UPDATE payment_attempts SET status='failed',failure_kind='other',completed_at=now() WHERE id=$1 AND status<>'captured'",[row.attempt_id]);
    await this.db.query("UPDATE payments SET status='failed',updated_at=now() WHERE id=$1 AND status<>'captured'",[row.payment_id]);
    await this.db.query("UPDATE wallet_topup_orders SET status='failed',updated_at=now() WHERE id=$1 AND status<>'paid'",[topupOrderId]);
    return {topupOrderId,status:"failed",credited:false,actionRequired:false};
  }

  async handleWebhook(input:{rawBody:Buffer;signature:string;timestamp:string}) {
    const cfg=this.config(), secret=process.env.CASHFREE_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException("Cashfree webhook secret is not configured.");
    if (!this.signatureValid(input.rawBody,input.timestamp,input.signature,secret)) throw new BadRequestException("Invalid Cashfree webhook signature.");
    let payload:{data?:{order?:{order_id?:string};payment?:{cf_payment_id?:string|number;payment_status?:string}}};
    try { payload=JSON.parse(input.rawBody.toString("utf8")); } catch { throw new BadRequestException("Invalid Cashfree webhook payload."); }
    const orderId=payload.data?.order?.order_id, cfPaymentId=String(payload.data?.payment?.cf_payment_id??""),
      status=payload.data?.payment?.payment_status;
    if (!orderId||!cfPaymentId||!status) throw new BadRequestException("Cashfree webhook is missing payment identifiers.");
    const eventId=`${cfPaymentId}:${status}`, hash=createHash("sha256").update(input.rawBody).digest("hex");
    const ins=await this.db.query<{id:string;processing_status:string;payload_sha256:string}>(
      `INSERT INTO payment_webhook_events(provider,provider_event_id,payload_sha256,payload)
       VALUES('cashfree',$1,$2,$3::jsonb) ON CONFLICT(provider,provider_event_id) DO NOTHING
       RETURNING id,processing_status,payload_sha256`,[eventId,hash,input.rawBody.toString("utf8")]);
    let event=ins.rows[0];
    if (!event) {
      const dup=await this.db.query<{id:string;processing_status:string;payload_sha256:string}>(
        "SELECT id,processing_status,payload_sha256 FROM payment_webhook_events WHERE provider='cashfree' AND provider_event_id=$1",[eventId]);
      event=dup.rows[0];
      if (!event||event.payload_sha256!==hash) throw new ConflictException("Conflicting duplicate Cashfree INR webhook.");
      if (event.processing_status==="processed") return {received:true,duplicate:true};
    }
    const ar=await this.db.query<{id:string;payment_id:string}>(
      "SELECT id,payment_id FROM payment_attempts WHERE provider='cashfree' AND provider_order_id=$1",[orderId]);
    const attempt=ar.rows[0]; if(!attempt) throw new ConflictException("Cashfree order is not associated with a payment.");
    const pr=await this.db.query<{id:string;customer_id:string;wallet_topup_order_id:string|null;purpose:string;status:string;amount_paise:string;currency:string}>(
      "SELECT id,customer_id,wallet_topup_order_id,purpose,status,amount_paise,currency FROM payments WHERE id=$1",[attempt.payment_id]);
    const payment=pr.rows[0];
    if(!payment||payment.purpose!=="wallet_topup"||!payment.wallet_topup_order_id||payment.currency!=="INR")
      throw new ConflictException("This Cashfree payment is not an INR Wallet recharge.");

    if(status!=="SUCCESS") {
      if(status==="FAILED"&&payment.status!=="captured") {
        await this.db.query("UPDATE payment_attempts SET status='failed',failure_kind='other',provider_payment_id=$1,completed_at=now() WHERE id=$2 AND status<>'captured'",[cfPaymentId,attempt.id]);
        await this.db.query("UPDATE payments SET status='failed',updated_at=now() WHERE id=$1 AND status<>'captured'",[payment.id]);
        await this.db.query("UPDATE wallet_topup_orders SET status='failed',updated_at=now() WHERE id=$1 AND status='pending'",[payment.wallet_topup_order_id]);
      }
      await this.db.query("UPDATE payment_webhook_events SET processing_status='processed',processed_at=now() WHERE id=$1",[event.id]);
      return {received:true,paymentStatus:status};
    }

    const verify=await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/payments`,{headers:{
      "x-client-id":cfg.clientId,"x-client-secret":cfg.clientSecret,"x-api-version":cfg.apiVersion,Accept:"application/json"},
      signal:AbortSignal.timeout(15000)});
    if(!verify.ok) throw new ServiceUnavailableException("Cashfree capture verification is temporarily unavailable.");
    const providerPayments=await verify.json() as Array<{cf_payment_id?:number|string;payment_status?:string;payment_amount?:number;payment_currency?:string}>;
    const paid=Array.isArray(providerPayments)?providerPayments.find(x=>String(x.cf_payment_id)===cfPaymentId):undefined;
    if(!paid||paid.payment_status!=="SUCCESS"||paid.payment_currency!=="INR"||
      String(parseInrAmountToPaise(paid.payment_amount))!==String(payment.amount_paise))
      throw new ConflictException("Cashfree capture does not match the INR recharge amount.");

    const client=await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT id FROM payment_attempts WHERE id=$1 FOR UPDATE",[attempt.id]);
      const locked=await client.query<{status:string}>("SELECT status FROM payments WHERE id=$1 FOR UPDATE",[payment.id]);
      if(!locked.rows[0]) throw new ConflictException("Payment record no longer exists.");
      if(locked.rows[0].status!=="captured") {
        await client.query("UPDATE payment_attempts SET status='captured',provider_payment_id=$1,completed_at=now() WHERE id=$2",[cfPaymentId,attempt.id]);
        await client.query("UPDATE payments SET status='captured',captured_amount_paise=amount_paise,captured_at=COALESCE(captured_at,now()),updated_at=now() WHERE id=$1",[payment.id]);
      }
      await client.query("COMMIT");
    } catch(e) { await client.query("ROLLBACK"); throw e; }
    finally { client.release(); }

    const credit=await this.wallet.creditCapturedTopup({customerId:payment.customer_id,topupOrderId:payment.wallet_topup_order_id,
      paymentId:payment.id,idempotencyKey:`cashfree-inr-wallet-credit-${payment.id}`});
    await this.db.query("UPDATE payment_webhook_events SET processing_status='processed',processed_at=now() WHERE id=$1",[event.id]);
    return {received:true,paymentStatus:"SUCCESS",credited:true,duplicate:credit.duplicate};
  }
}
