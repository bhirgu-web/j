import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { CoinWalletService } from "./coin-wallet.service";

type ActiveSession={
  id:string;booking_id:string;customer_id:string;last_billed_at:Date|string|null;
  rate_snapshot:Record<string,unknown>;balance_coins:string;
};

@Injectable()
export class ConsultationBillingWorker implements OnModuleInit,OnModuleDestroy {
  private timer:NodeJS.Timeout|undefined;
  private running=false;
  constructor(private readonly db:DatabaseService,private readonly wallet:CoinWalletService){}
  onModuleInit(){
    // Explicit opt-in: do not debit customer wallets until the operator enables the worker.
    if(process.env.CONSULTATION_BILLING_WORKER_ENABLED!=="true")return;
    this.timer=setInterval(()=>{void this.runSafely();},10_000);
    this.timer.unref?.();
    void this.runSafely();
  }
  onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
  private async runSafely(){
    if(this.running)return;
    this.running=true;
    try{await this.processDueSessions();}catch(error){console.error("Consultation billing worker cycle failed",error);}finally{this.running=false;}
  }
  async processDueSessions(){
    const lock=await this.db.getPool().connect();
    let locked=false;
    try{
      const result=await lock.query<{locked:boolean}>("SELECT pg_try_advisory_lock(73190421) AS locked");
      locked=result.rows[0]?.locked===true;
      if(!locked)return {locked:false,processed:0};
      const found=await lock.query<ActiveSession>(
        `SELECT s.id,s.booking_id,s.customer_id,s.last_billed_at,s.rate_snapshot,w.balance_coins
         FROM consultation_coin_sessions s
         JOIN coin_wallets w ON w.customer_id=s.customer_id
         JOIN bookings b ON b.id=s.booking_id AND b.status='in_progress'
         WHERE s.status='active'
         ORDER BY s.started_at ASC
         LIMIT 250`);
      let processed=0;
      const cycleNow=Date.now();
      for(const session of found.rows){
        const unit=String(session.rate_snapshot?.billingUnit??"");
        const coinsPerUnit=Number(session.rate_snapshot?.coinsPerUnit);
        if(unit!=="per_minute"||!Number.isSafeInteger(coinsPerUnit)||coinsPerUnit<=0){
          await this.db.query(
            "UPDATE consultation_coin_sessions SET status='reconciliation_required',version=version+1,updated_at=now() WHERE id=$1 AND status='active'",
            [session.id]);
          await this.db.query(
            "INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload) VALUES($1,$2,$3,'billing_error',$4,$5::jsonb) ON CONFLICT(event_key) DO NOTHING",
            [session.id,session.booking_id,session.customer_id,"session:"+session.id+":unsupported_billing_unit",JSON.stringify({billingUnit:unit,reason:"unsupported_billing_unit"})]);
          continue;
        }
        if(!session.last_billed_at)continue;
        let lastBilled=new Date(session.last_billed_at);
        if(!Number.isFinite(lastBilled.getTime()))continue;

        // Catch up every elapsed minute after a worker restart/sleep. A bounded
        // batch prevents one stale session monopolising a worker cycle.
        let stopped=false;
        let catchUpPeriods=0;
        while(cycleNow>=lastBilled.getTime()+60_000&&catchUpPeriods<250){
          const periodEnd=new Date(lastBilled.getTime()+60_000);
          const debit=await this.wallet.spendForConsultation({
            customerId:session.customer_id,bookingId:session.booking_id,
            amountCoins:coinsPerUnit,
            idempotencyKey:"consultation:"+session.id+":minute:"+periodEnd.getTime(),
            billingPeriodEndAt:periodEnd,
          });
          processed++;
          catchUpPeriods++;
          lastBilled=periodEnd;
          if(debit.stopRequired){stopped=true;break;}
        }
        if(stopped)continue;

        // If still behind after the bounded batch, the next cycle continues
        // catch-up; do not send a misleading "one minute left" warning yet.
        if(cycleNow>=lastBilled.getTime()+60_000)continue;

        const current=await this.db.query<{balance_coins:string}>(
          "SELECT balance_coins FROM coin_wallets WHERE customer_id=$1",[session.customer_id]);
        const balance=BigInt(current.rows[0]?.balance_coins??"0");
        // Less than two full units remain, so funded time is at most one minute.
        if(balance>0n&&balance<BigInt(coinsPerUnit)*2n){
          await this.db.query(
            "INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload) VALUES($1,$2,$3,'balance_warning',$4,$5::jsonb) ON CONFLICT(event_key) DO NOTHING",
            [session.id,session.booking_id,session.customer_id,"session:"+session.id+":balance_warning",JSON.stringify({balanceCoins:balance.toString(),coinsPerMinute:coinsPerUnit,warningBeforeEndSeconds:60})]);
        }
      }
      return {locked:true,processed};
    }finally{
      if(locked)await lock.query("SELECT pg_advisory_unlock(73190421)");
      lock.release();
    }
  }
}
