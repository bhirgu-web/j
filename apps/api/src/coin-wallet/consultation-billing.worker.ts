import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { InrWalletService } from "./inr-wallet.service";

type ActiveInrSession={
  id:string;booking_id:string;customer_id:string;last_billed_at:Date|string|null;
  inr_rate_snapshot:Record<string,unknown>;
};

@Injectable()
export class ConsultationBillingWorker implements OnModuleInit,OnModuleDestroy {
  private timer:NodeJS.Timeout|undefined;
  private running=false;
  constructor(private readonly db:DatabaseService,private readonly wallet:InrWalletService){}
  onModuleInit(){
    // INR billing is opt-in until sandbox E2E, monitoring and explicit production approval.
    if(process.env.CONSULTATION_BILLING_WORKER_ENABLED!=="true")return;
    this.timer=setInterval(()=>{void this.runSafely();},10_000);
    this.timer.unref?.();
    void this.runSafely();
  }
  onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
  private async runSafely(){
    if(this.running)return;
    this.running=true;
    try{await this.processDueSessions();}catch(error){console.error("INR consultation billing worker cycle failed",error);}finally{this.running=false;}
  }

  private async stopForInsufficientBalance(session:ActiveInrSession,reason:"balance_exhausted"|"technical_failure",payload:Record<string,unknown>){
    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      // Match the billing debit lock order (booking -> session) to avoid
      // deadlocks with a concurrent provider-close webhook.
      await client.query("SELECT id FROM bookings WHERE id=$1 FOR UPDATE",[session.booking_id]);
      const ended=await client.query<{id:string;booking_id:string;customer_id:string}>(
        `UPDATE consultation_coin_sessions
         SET status='ended',ended_at=COALESCE(ended_at,now()),stop_reason=$2,
             version=version+1,updated_at=now()
         WHERE id=$1 AND status='active'
         RETURNING id,booking_id,customer_id`,
        [session.id,reason]);
      if(ended.rows[0]){
        await client.query(
          "UPDATE bookings SET status='completed',updated_at=now() WHERE id=$1 AND status='in_progress'",
          [session.booking_id]);
        const eventType=reason==="balance_exhausted"?"balance_exhausted":"billing_error";
        await client.query(
          `INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload)
           VALUES($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT(event_key) DO NOTHING`,
          [session.id,session.booking_id,session.customer_id,eventType,
            "session:"+session.id+":"+reason,JSON.stringify(payload)]);
      }
      await client.query("COMMIT");
      return Boolean(ended.rows[0]);
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }

  async processDueSessions(){
    const lock=await this.db.getPool().connect();
    let locked=false;
    try{
      const result=await lock.query<{locked:boolean}>("SELECT pg_try_advisory_lock(73190421) AS locked");
      locked=result.rows[0]?.locked===true;
      if(!locked)return {locked:false,processed:0,stopped:0};
      const found=await lock.query<ActiveInrSession>(
        `SELECT s.id,s.booking_id,s.customer_id,s.last_billed_at,s.inr_rate_snapshot
         FROM consultation_coin_sessions s
         JOIN bookings b ON b.id=s.booking_id AND b.status='in_progress'
         WHERE s.status='active' AND s.inr_rate_snapshot IS NOT NULL
         ORDER BY s.started_at ASC LIMIT 250`);
      let processed=0,stopped=0;
      const cycleNow=Date.now();
      for(const session of found.rows){
        const snapshot=session.inr_rate_snapshot;
        const pricingMethod=snapshot?.pricingMethod;
        const amountPaise=Number(snapshot?.pricePaise);
        if(snapshot?.currency!=="INR"||pricingMethod!=="per_minute"||
           !Number.isSafeInteger(amountPaise)||amountPaise<=0){
          if(await this.stopForInsufficientBalance(session,"technical_failure",{reason:"invalid_or_unsupported_inr_snapshot"}))stopped++;
          continue;
        }
        if(!session.last_billed_at)continue;
        let lastBilled=new Date(session.last_billed_at);
        if(!Number.isFinite(lastBilled.getTime()))continue;
        let stop=false,catchUpPeriods=0;
        while(cycleNow>=lastBilled.getTime()+60_000&&catchUpPeriods<250){
          const periodEnd=new Date(lastBilled.getTime()+60_000);
          const debit=await this.wallet.debitConsultationMinute({
            customerId:session.customer_id,bookingId:session.booking_id,amountPaise,
            idempotencyKey:"consultation:"+session.id+":minute:"+periodEnd.getTime(),
            billingPeriodEndAt:periodEnd,
          });
          processed++;catchUpPeriods++;
          if(debit.stopRequired){
            stop=true;
            if(await this.stopForInsufficientBalance(session,"balance_exhausted",{
              reason:debit.stopReason??"balance_exhausted",balanceAfterPaise:debit.balanceAfterPaise,
              requiredNextMinutePaise:amountPaise,periodEnd:periodEnd.toISOString(),
            }))stopped++;
            break;
          }
          lastBilled=periodEnd;
        }
        if(stop||cycleNow>=lastBilled.getTime()+60_000)continue;
        const current=await this.db.query<{balance_paise:string}>(
          "SELECT balance_paise FROM inr_wallets WHERE customer_id=$1",[session.customer_id]);
        const balance=BigInt(current.rows[0]?.balance_paise??"0");
        if(balance<BigInt(amountPaise)*2n){
          await this.db.query(
            `INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload)
             VALUES($1,$2,$3,'balance_warning',$4,$5::jsonb) ON CONFLICT(event_key) DO NOTHING`,
            [session.id,session.booking_id,session.customer_id,
              "session:"+session.id+":balance_warning",
              JSON.stringify({balancePaise:balance.toString(),pricePaisePerMinute:amountPaise,warningBeforeEndSeconds:60})]);
        }
      }
      return {locked:true,processed,stopped};
    }finally{
      if(locked)await lock.query("SELECT pg_advisory_unlock(73190421)");
      lock.release();
    }
  }
}
