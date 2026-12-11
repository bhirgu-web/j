import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";

type Provider = "cashfree" | "razorpay";
type RefundRow = {
  id:string; payment_id:string; payment_attempt_id:string; provider:Provider;
  provider_refund_id:string|null; amount_paise:string; status:string; idempotency_key:string;
  original_provider_order_id:string; original_provider_payment_id:string;
  exceptional_case_id:string;
};

@Injectable()
export class ExceptionalRefundExecutionService {
  constructor(private readonly db:DatabaseService) {}

  private enabled() {
    if (process.env.KPFJ_REFUND_EXECUTION_ENABLED !== "true") {
      throw new ServiceUnavailableException("Refund execution is disabled. Enable only after sandbox verification and owner approval.");
    }
  }

  private async credentials(provider:Provider):Promise<{baseUrl:string;headers:Record<string,string>}> {
    if(provider==="cashfree") {
      const clientId=process.env.CASHFREE_CLIENT_ID, clientSecret=process.env.CASHFREE_CLIENT_SECRET;
      const environment=process.env.CASHFREE_ENVIRONMENT??"sandbox";
      if(!clientId||!clientSecret||!["sandbox","production"].includes(environment))
        throw new ServiceUnavailableException("Original Cashfree account credentials are not configured.");
      if(environment==="production"&&process.env.KPFJ_REFUND_LIVE_ENABLED!=="true")
        throw new ServiceUnavailableException("Live Cashfree refunds require the separate KPFJ_REFUND_LIVE_ENABLED approval gate.");
      return {baseUrl:environment==="production"?"https://api.cashfree.com/pg":"https://sandbox.cashfree.com/pg",
        headers:{"x-client-id":clientId,"x-client-secret":clientSecret,
          "x-api-version":process.env.CASHFREE_API_VERSION??"2025-01-01"}};
    }
    const keyId=process.env.RAZORPAY_KEY_ID, keySecret=process.env.RAZORPAY_KEY_SECRET;
    if(!keyId||!keySecret) throw new ServiceUnavailableException("Original Razorpay account credentials are not configured.");
    if(keyId.startsWith("rzp_live_")&&process.env.KPFJ_REFUND_LIVE_ENABLED!=="true")
      throw new ServiceUnavailableException("Live Razorpay refunds require the separate KPFJ_REFUND_LIVE_ENABLED approval gate.");
    return {baseUrl:"https://api.razorpay.com/v1",
      headers:{Authorization:"Basic "+Buffer.from(keyId+":"+keySecret).toString("base64")}};
  }

  private async loadOrCreate(caseId:string,actorId:string):Promise<RefundRow> {
    const client=await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const found=await client.query<RefundRow>(
        `SELECT r.id,r.payment_id,r.payment_attempt_id,r.provider,r.provider_refund_id,
          r.amount_paise,r.status,r.idempotency_key,r.original_provider_order_id,
          r.original_provider_payment_id,r.exceptional_case_id
         FROM payment_refunds r WHERE r.exceptional_case_id=$1 FOR UPDATE`,[caseId]);
      if(found.rows[0]) { await client.query("COMMIT"); return found.rows[0]; }
      const c=await client.query<{
        id:string;status:string;payment_id:string;payment_attempt_id:string;original_provider:Provider;
        original_provider_order_id:string;original_provider_payment_id:string;approved_amount_paise:string;
        captured_amount_snapshot_paise:string;review_reason:string;
      }>(
        `SELECT id,status,payment_id,payment_attempt_id,original_provider,original_provider_order_id,
          original_provider_payment_id,approved_amount_paise,captured_amount_snapshot_paise,review_reason
         FROM exceptional_consultation_refund_cases WHERE id=$1 FOR UPDATE`,[caseId]);
      const row=c.rows[0];
      if(!row||!["approved","partially_approved"].includes(row.status))
        throw new ConflictException("Only a final approved Super Admin case can be executed.");
      if(Number(row.approved_amount_paise)<=0) throw new ConflictException("Approved refund amount must be positive.");
      const idempotencyKey="kpfj-exceptional-"+row.id.replace(/-/g,"");
      const requestRef="KPFJ"+row.id.replace(/-/g,"").toUpperCase();
      const inserted=await client.query<RefundRow>(
        `INSERT INTO payment_refunds(payment_id,payment_attempt_id,provider,provider_refund_id,
          amount_paise,status,reason,idempotency_key,currency,captured_amount_snapshot_paise,
          original_provider_order_id,original_provider_payment_id,requested_by,approved_by,approved_at,
          exceptional_case_id)
         VALUES($1,$2,$3,$4,$5,'created',$6,$7,'INR',$8,$9,$10,$11,$12,now(),$13)
         RETURNING id,payment_id,payment_attempt_id,provider,provider_refund_id,amount_paise,status,
          idempotency_key,original_provider_order_id,original_provider_payment_id,exceptional_case_id`,
        [row.payment_id,row.payment_attempt_id,row.original_provider,
          row.original_provider==="cashfree"?requestRef:null,row.approved_amount_paise,
          "Super Admin exceptional consultation refund: "+row.review_reason,idempotencyKey,
          row.captured_amount_snapshot_paise,row.original_provider_order_id,row.original_provider_payment_id,
          actorId,actorId,row.id]);
      await client.query(
        `INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
         VALUES($1,'exceptional_consultation_refund.execution_intent_created','payment_refund',$2,
          jsonb_build_object('case_id',$3,'provider',$4,'amount_paise',$5,'idempotency_key',$6))`,
        [actorId,inserted.rows[0].id,row.id,row.original_provider,row.approved_amount_paise,idempotencyKey]);
      await client.query("COMMIT");
      return inserted.rows[0];
    } catch(e) {
      await client.query("ROLLBACK");
      const pgError=e as {code?:string;constraint?:string};
      // The unique index arbitrates concurrent first-time requests. After the
      // losing transaction rolls back, re-read the winner and continue safely.
      if(pgError.code==="23505"&&pgError.constraint==="payment_refunds_exceptional_case_unique_idx") {
        const existing=await this.db.query<RefundRow>(
          `SELECT r.id,r.payment_id,r.payment_attempt_id,r.provider,r.provider_refund_id,
            r.amount_paise,r.status,r.idempotency_key,r.original_provider_order_id,
            r.original_provider_payment_id,r.exceptional_case_id
           FROM payment_refunds r WHERE r.exceptional_case_id=$1`,
          [caseId],
        );
        if(existing.rows[0]) return existing.rows[0];
      }
      throw e;
    }
    finally { client.release(); }
  }

  /**
   * Atomically claim the one permitted provider-create attempt.
   * The conditional UPDATE is the cross-process mutex: only one request can
   * move a refund from created to pending. Pending is deliberately durable
   * before network I/O so a timeout or process crash can only be reconciled,
   * never blindly submitted a second time.
   */
  private async claimExecution(refundId:string):Promise<boolean> {
    const claimed=await this.db.query<{id:string}>(
      `UPDATE payment_refunds
       SET status='pending',updated_at=now()
       WHERE id=$1 AND status='created'
       RETURNING id`,
      [refundId],
    );
    return claimed.rowCount===1;
  }

  async execute(caseId:string,actorId:string) {
    this.enabled();
    const refund=await this.loadOrCreate(caseId,actorId);
    if(refund.status!=="created") return {refundId:refund.id,status:refund.status,
      message:"An existing provider request must be reconciled; no second request was sent."};
    const cfg=await this.credentials(refund.provider);
    const amount=Number(refund.amount_paise);
    const body=refund.provider==="cashfree"
      ? {refund_amount:amount/100,refund_id:refund.provider_refund_id,
          refund_note:"Karma Phal Jyotish approved exceptional consultation refund"}
      : {amount,notes:{platform:"Karma Phal Jyotish",refund_reference:refund.id}};
    const url=refund.provider==="cashfree"
      ? cfg.baseUrl+"/orders/"+encodeURIComponent(refund.original_provider_order_id)+"/refunds"
      : cfg.baseUrl+"/payments/"+encodeURIComponent(refund.original_provider_payment_id)+"/refund";
    const headers:Record<string,string>={...cfg.headers,"Content-Type":"application/json"};
    if(refund.provider==="cashfree") headers["x-idempotency-key"]=refund.idempotency_key;
    else headers["X-Refund-Idempotency"]=refund.idempotency_key;

    // Claim after credentials/configuration validation but before any provider
    // request. A competing request sees pending and must reconcile, not POST.
    if(!await this.claimExecution(refund.id)) {
      const current=await this.db.query<{status:string}>(
        "SELECT status FROM payment_refunds WHERE id=$1",[refund.id]);
      return {refundId:refund.id,status:current.rows[0]?.status??"unknown",
        message:"Another request already claimed this refund. Reconcile the original provider request; no second request was sent."};
    }

    let response:Response, payload:Record<string,unknown>;
    try {
      response=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
      const rawPayload=await response.json() as Record<string,unknown>|Record<string,unknown>[];
      // Cashfree's refund entity is documented as a one-item collection in some
      // response examples and as a single entity in others. Normalize only the
      // exact merchant refund reference; never guess when multiple entries exist.
      if(refund.provider==="cashfree"&&Array.isArray(rawPayload)) {
        const matches=rawPayload.filter(item=>String(item.refund_id??"")===String(refund.provider_refund_id??""));
        if(matches.length!==1) throw new Error("Cashfree refund response did not contain exactly one matching refund.");
        payload=matches[0];
      } else if(!Array.isArray(rawPayload)) payload=rawPayload;
      else throw new Error("Unexpected provider refund response shape.");
    } catch {
      await this.markReconciliation(refund.id,{reason:"provider_request_outcome_unknown"});
      return {refundId:refund.id,status:"needs_reconciliation",provider:refund.provider,
        message:"Provider outcome is unknown. Reconcile with the same provider before retrying."};
    }
    if(!response.ok) {
      await this.markReconciliation(refund.id,{httpStatus:response.status,response:payload});
      return {refundId:refund.id,status:"needs_reconciliation",provider:refund.provider,
        message:"Provider did not return a verified final outcome. Manual reconciliation is required."};
    }
    const amountMatches=refund.provider==="cashfree"
      ? payload.order_id===refund.original_provider_order_id
        && payload.refund_currency==="INR"
        && Math.round(Number(payload.refund_amount)*100)===amount
        && String(payload.refund_id??"")===String(refund.provider_refund_id??"")
      : payload.payment_id===refund.original_provider_payment_id
        && payload.currency==="INR" && Number(payload.amount)===amount;
    if(!amountMatches) {
      await this.markReconciliation(refund.id,{reason:"provider_response_lineage_or_amount_mismatch",response:payload});
      return {refundId:refund.id,status:"needs_reconciliation",provider:refund.provider,
        message:"Provider response did not match the original payment, currency or exact approved amount."};
    }
    const providerRefundId=refund.provider==="cashfree"
      ? String(payload.refund_id??refund.provider_refund_id??"")
      : String(payload.id??"");
    const providerStatus=String(refund.provider==="cashfree"?payload.refund_status??"":payload.status??"").toUpperCase();
    const status=providerStatus==="SUCCESS"||providerStatus==="PROCESSED"?"processed"
      :providerStatus==="FAILED"?"failed":"pending";
    if(!providerRefundId) {
      await this.markReconciliation(refund.id,{response:payload,reason:"provider_refund_id_missing"});
      return {refundId:refund.id,status:"needs_reconciliation",provider:refund.provider};
    }
    await this.persistProviderResponse(refund.id,providerRefundId,status,payload);
    return {refundId:refund.id,providerRefundId,provider:refund.provider,status,
      message:status==="processed"?"Provider reports refund processed; customer settlement still requires reconciliation.":"Provider accepted the request; this is not a completed refund."};
  }

  async reconcile(refundId:string) {
    this.enabled();
    const found=await this.db.query<RefundRow>(
      `SELECT id,payment_id,payment_attempt_id,provider,provider_refund_id,amount_paise,status,
        idempotency_key,original_provider_order_id,original_provider_payment_id,exceptional_case_id
       FROM payment_refunds WHERE id=$1`,[refundId]);
    const refund=found.rows[0];
    if(!refund) throw new ConflictException("Refund execution record not found.");
    if(refund.status==="processed"||refund.status==="failed"||refund.status==="cancelled")
      return {refundId:refund.id,status:refund.status,final:true};
    const cfg=await this.credentials(refund.provider);
    let url:string;
    if(refund.provider==="cashfree") {
      if(!refund.provider_refund_id) throw new ConflictException("Cashfree refund reference is missing; manual provider reconciliation is required.");
      url=cfg.baseUrl+"/orders/"+encodeURIComponent(refund.original_provider_order_id)+"/refunds/"+encodeURIComponent(refund.provider_refund_id);
    } else {
      if(refund.provider_refund_id) {
        url=cfg.baseUrl+"/payments/"+encodeURIComponent(refund.original_provider_payment_id)+"/refunds/"+encodeURIComponent(refund.provider_refund_id);
      } else {
        // Unknown Razorpay create response: inspect refunds for the original payment.
        // Never submit a new request from the reconciliation endpoint.
        url=cfg.baseUrl+"/payments/"+encodeURIComponent(refund.original_provider_payment_id)+"/refunds";
      }
    }
    let response:Response,payload:Record<string,unknown>;
    const requestHeaders:Record<string,string>={...cfg.headers};
    try { response=await fetch(url,{headers:requestHeaders,signal:AbortSignal.timeout(15000)});payload=await response.json() as Record<string,unknown>; }
    catch { throw new ServiceUnavailableException("Original provider refund status is unavailable; keep the refund reserved."); }
    if(!response.ok) throw new ServiceUnavailableException("Original provider refund status could not be verified.");
    if(refund.provider==="razorpay"&&!refund.provider_refund_id) {
      const items=Array.isArray(payload.items)?payload.items as Record<string,unknown>[]:[];
      const match=items.find(item=>{
        const notes=item.notes&&typeof item.notes==="object"?item.notes as Record<string,unknown>:{};
        return notes.refund_reference===refund.id;
      });
      if(!match) throw new ServiceUnavailableException("No matching Razorpay refund is visible yet. The request remains reserved; do not create another refund.");
      payload=match;
    }
    const amountMatches=refund.provider==="cashfree"
      ? payload.order_id===refund.original_provider_order_id && payload.refund_currency==="INR"
        && Math.round(Number(payload.refund_amount)*100)===Number(refund.amount_paise)
        && String(payload.refund_id??"")===String(refund.provider_refund_id??"")
      : payload.payment_id===refund.original_provider_payment_id && payload.currency==="INR"
        && Number(payload.amount)===Number(refund.amount_paise);
    if(!amountMatches) throw new ConflictException("Provider refund does not match the immutable payment lineage and exact INR amount.");
    const providerStatus=String(refund.provider==="cashfree"?payload.refund_status??"":payload.status??"").toUpperCase();
    const status=providerStatus==="SUCCESS"||providerStatus==="PROCESSED"?"processed"
      :providerStatus==="FAILED"?"failed":"pending";
    const resolvedProviderRefundId=refund.provider_refund_id??String(payload.id??payload.refund_id??"");
    if(!resolvedProviderRefundId) throw new ConflictException("Provider refund identifier is missing from the verified status response.");
    await this.persistProviderResponse(refund.id,resolvedProviderRefundId,status,payload);
    return {refundId:refund.id,providerRefundId:resolvedProviderRefundId,status,provider:refund.provider,final:status==="processed"||status==="failed"};
  }



  /**
   * Cross-process webhook mutex. The conditional UPDATE is the only operation
   * that grants ownership; PostgreSQL row locking ensures concurrent deliveries
   * cannot both claim the same provider event. A crashed worker's lease expires
   * after five minutes, allowing a provider retry to recover processing.
   */
  private async claimWebhookEvent(provider:Provider,eventKey:string,rawBody:Buffer):Promise<{id:string;claimed:boolean}> {
    const hash=createHash("sha256").update(rawBody).digest("hex");
    const inserted=await this.db.query<{id:string}>(
      `INSERT INTO payment_webhook_events(provider,provider_event_id,payload_sha256,payload)
       VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(provider,provider_event_id) DO NOTHING
       RETURNING id`,
      [provider,eventKey,hash,rawBody.toString("utf8")],
    );
    if(inserted.rows[0]) {
      const claim=await this.db.query<{id:string}>(
        `UPDATE payment_webhook_events SET processing_status='processing',
           processing_started_at=now(),processing_error_code=NULL
         WHERE id=$1 AND processing_status='received'
         RETURNING id`,
        [inserted.rows[0].id],
      );
      return {id:inserted.rows[0].id,claimed:claim.rowCount===1};
    }

    const existing=await this.db.query<{id:string;payload_sha256:string;processing_status:string}>(
      `SELECT id,payload_sha256,processing_status FROM payment_webhook_events
       WHERE provider=$1 AND provider_event_id=$2`,
      [provider,eventKey],
    );
    const prior=existing.rows[0];
    if(!prior||prior.payload_sha256!==hash)
      throw new ConflictException(`Conflicting duplicate ${provider} refund webhook event.`);
    if(prior.processing_status==="processed"||prior.processing_status==="ignored")
      return {id:prior.id,claimed:false};

    const reclaimed=await this.db.query<{id:string}>(
      `UPDATE payment_webhook_events SET processing_status='processing',
         processing_started_at=now(),processing_error_code=NULL
       WHERE id=$1 AND (
         processing_status IN ('received','failed')
         OR (processing_status='processing'
           AND processing_started_at < now() - interval '5 minutes')
       )
       RETURNING id`,
      [prior.id],
    );
    return {id:prior.id,claimed:reclaimed.rowCount===1};
  }

  async handleCashfreeRefundWebhook(input:{rawBody:Buffer;signature:string;timestamp:string;eventId:string}) {
    const secret=process.env.CASHFREE_WEBHOOK_SECRET;
    if(!secret) throw new ServiceUnavailableException("Cashfree webhook secret is not configured.");
    if(!input.timestamp||!input.signature||!/^[A-Za-z0-9+/]+={0,2}$/.test(input.signature))
      throw new BadRequestException("Cashfree refund webhook signature headers are missing or malformed.");
    // Cashfree timestamps are Unix epoch milliseconds. Reject stale/future
    // signed deliveries as well as invalid signatures to limit replay windows.
    const timestampMs=Number(input.timestamp);
    const toleranceMs=Number(process.env.CASHFREE_WEBHOOK_TOLERANCE_MS??300000);
    if(!Number.isSafeInteger(timestampMs)||timestampMs<=0
      ||!Number.isSafeInteger(toleranceMs)||toleranceMs<1000||toleranceMs>3600000
      ||Math.abs(Date.now()-timestampMs)>toleranceMs)
      throw new BadRequestException("Cashfree refund webhook timestamp is outside the allowed replay window.");
    const expected=createHmac("sha256",secret).update(input.timestamp+input.rawBody.toString("utf8")).digest();
    const received=Buffer.from(input.signature,"base64");
    if(received.length!==expected.length||!timingSafeEqual(received,expected))
      throw new BadRequestException("Invalid Cashfree refund webhook signature.");
    let payload:Record<string,any>;
    try{payload=JSON.parse(input.rawBody.toString("utf8")) as Record<string,any>;}
    catch{throw new BadRequestException("Invalid Cashfree refund webhook payload.");}
    const event=String(payload.type??"");
    if(event!=="REFUND_STATUS_WEBHOOK") return {received:true,ignored:true,event};
    const refund=payload.data?.refund as Record<string,any>|undefined;
    if(!refund?.refund_id||!refund.order_id||refund.cf_payment_id===undefined
      ||refund.refund_amount===undefined||!refund.refund_currency||!refund.refund_status)
      throw new BadRequestException("Cashfree refund webhook is missing required refund/payment lineage.");
    const refundReference=String(refund.refund_id);
    const eventKey=input.eventId||createHash("sha256").update(input.rawBody).digest("hex");
    const webhook=await this.claimWebhookEvent("cashfree",eventKey,input.rawBody);
    if(!webhook.claimed) return {received:true,duplicate:true};
    const found=await this.db.query<RefundRow>(
      `SELECT r.id,r.payment_id,r.payment_attempt_id,r.provider,r.provider_refund_id,r.amount_paise,r.status,
        r.idempotency_key,r.original_provider_order_id,r.original_provider_payment_id,r.exceptional_case_id
       FROM payment_refunds r
       WHERE r.provider='cashfree' AND r.original_provider_order_id=$1
         AND r.provider_refund_id=$2
       LIMIT 1`,
      [String(refund.order_id),refundReference]);
    const row=found.rows[0];
    if(!row) throw new ConflictException("Cashfree refund webhook does not match a known original refund intent.");
    if(String(refund.order_id)!==row.original_provider_order_id
      ||String(refund.cf_payment_id)!==row.original_provider_payment_id
      ||refund.refund_currency!=="INR"
      ||Math.round(Number(refund.refund_amount)*100)!==Number(row.amount_paise))
      throw new ConflictException("Cashfree refund webhook does not match the immutable original payment, currency or exact INR amount.");
    const providerStatus=String(refund.refund_status).toUpperCase();
    const status=providerStatus==="SUCCESS"?"processed"
      :providerStatus==="FAILED"?"failed"
      :providerStatus==="CANCELLED"?"cancelled"
      :["PENDING","ONHOLD"].includes(providerStatus)?"pending":null;
    if(!status) throw new ConflictException("Unknown Cashfree refund status; keep the reservation for manual reconciliation.");
    await this.persistProviderResponse(row.id,refundReference,status,refund);
    await this.db.query(
      "UPDATE payment_webhook_events SET processing_status='processed',processed_at=now(),processing_started_at=NULL,processing_error_code=NULL WHERE id=$1",
      [webhook.id]);
    return {received:true,refundId:row.id,status};
  }

  async handleRazorpayRefundWebhook(input:{rawBody:Buffer;signature:string;eventId:string}) {
    const secret=process.env.RAZORPAY_WEBHOOK_SECRET;
    if(!secret) throw new ServiceUnavailableException("Razorpay refund webhook secret is not configured.");
    const received=Buffer.from(input.signature??"","hex");
    const expected=createHmac("sha256",secret).update(input.rawBody).digest();
    if(received.length!==expected.length||!timingSafeEqual(received,expected))
      throw new BadRequestException("Invalid Razorpay refund webhook signature.");
    let payload:Record<string,any>;
    try{payload=JSON.parse(input.rawBody.toString("utf8")) as Record<string,any>;}
    catch{throw new BadRequestException("Invalid Razorpay refund webhook payload.");}
    const event=String(payload.event??"");
    if(!["refund.created","refund.processed","refund.failed"].includes(event))
      return {received:true,ignored:true,event};
    const refundEntity=payload.payload?.refund?.entity as Record<string,any>|undefined;
    const paymentEntity=payload.payload?.payment?.entity as Record<string,any>|undefined;
    if(!refundEntity?.id||!refundEntity.payment_id||!paymentEntity?.id)
      throw new BadRequestException("Razorpay refund webhook is missing refund/payment identifiers.");
    const eventKey=input.eventId||createHash("sha256").update(input.rawBody).digest("hex");
    const webhook=await this.claimWebhookEvent("razorpay",eventKey,input.rawBody);
    if(!webhook.claimed) return {received:true,duplicate:true};
    const internalReference=refundEntity.notes?.refund_reference;
    const found=await this.db.query<RefundRow>(
      `SELECT r.id,r.payment_id,r.payment_attempt_id,r.provider,r.provider_refund_id,r.amount_paise,r.status,
        r.idempotency_key,r.original_provider_order_id,r.original_provider_payment_id,r.exceptional_case_id
       FROM payment_refunds r
       WHERE r.provider='razorpay' AND r.payment_id IN (
         SELECT payment_id FROM payment_attempts
         WHERE provider='razorpay' AND provider_payment_id=$1
       ) AND (r.provider_refund_id=$2 OR r.id::text=$3)
       LIMIT 1`,
      [paymentEntity.id,String(refundEntity.id),typeof internalReference==="string"?internalReference:""]);
    const row=found.rows[0];
    if(!row) throw new ConflictException("Razorpay refund webhook does not match a known original payment/refund intent.");
    if(refundEntity.payment_id!==row.original_provider_payment_id
      ||paymentEntity.id!==row.original_provider_payment_id
      ||refundEntity.currency!=="INR"
      ||Number(refundEntity.amount)!==Number(row.amount_paise))
      throw new ConflictException("Razorpay refund webhook does not match the immutable original payment and exact INR amount.");
    const status=event==="refund.processed"?"processed":event==="refund.failed"?"failed":"pending";
    await this.persistProviderResponse(row.id,String(refundEntity.id),status,refundEntity);
    await this.db.query(
      "UPDATE payment_webhook_events SET processing_status='processed',processed_at=now(),processing_started_at=NULL,processing_error_code=NULL WHERE id=$1",
      [webhook.id]);
    return {received:true,refundId:row.id,status};
  }

  private async markReconciliation(id:string,metadata:Record<string,unknown>) {
    await this.db.query(
      `UPDATE payment_refunds SET status=CASE WHEN status IN ('processed','failed','cancelled') THEN status ELSE 'needs_reconciliation' END,
        provider_response=$2::jsonb,
        reconciliation_required_at=COALESCE(reconciliation_required_at,now()),updated_at=now() WHERE id=$1`,
      [id,JSON.stringify(metadata)]);
  }

  private async persistProviderResponse(id:string,providerRefundId:string,status:string,payload:Record<string,unknown>) {
    await this.db.query(
      `UPDATE payment_refunds SET provider_refund_id=COALESCE(provider_refund_id,$2),
        status=CASE WHEN status IN ('processed','failed','cancelled') THEN status ELSE $3 END,
        provider_response=$4::jsonb,
        processed_at=CASE WHEN $3='processed' THEN COALESCE(processed_at,now()) ELSE processed_at END,
        reconciliation_required_at=CASE WHEN $3='pending' THEN COALESCE(reconciliation_required_at,now()) ELSE reconciliation_required_at END,
        updated_at=now() WHERE id=$1`,
      [id,providerRefundId,status,JSON.stringify(payload)]);
  }
}
