import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { createHmac, randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service";

type ClaimedEvent={id:string;session_id:string;event_type:string};
function b64(value:Buffer|string){return Buffer.from(value).toString("base64url");}
function managementToken(accessKey:string,secret:string){
  const now=Math.floor(Date.now()/1000);
  const header=b64(JSON.stringify({alg:"HS256",typ:"JWT"}));
  const body=b64(JSON.stringify({access_key:accessKey,type:"management",version:2,jti:randomUUID(),iat:now,nbf:now,exp:now+300}));
  const input=header+"."+body;
  return input+"."+createHmac("sha256",secret).update(input).digest("base64url");
}

@Injectable()
export class ConsultationTransportEnforcementWorker implements OnModuleInit,OnModuleDestroy {
  private timer:NodeJS.Timeout|undefined;
  private running=false;
  constructor(private readonly db:DatabaseService){}
  onModuleInit(){
    if(process.env.KPFJ_100MS_CALLS_ENABLED!=="true")return;
    this.timer=setInterval(()=>{void this.runSafely();},5000);
    this.timer.unref?.();
    void this.runSafely();
  }
  onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
  private async runSafely(){
    if(this.running)return;
    this.running=true;
    try{await this.processPendingStops();}catch(error){console.error("Consultation transport enforcement cycle failed",error);}finally{this.running=false;}
  }
  async processPendingStops(){
    const client=await this.db.getPool().connect();
    let events:ClaimedEvent[]=[];
    try{
      await client.query("BEGIN");
      const claimed=await client.query<ClaimedEvent>(
        `WITH due AS (
          SELECT id FROM consultation_session_events
          WHERE event_type IN ('balance_exhausted','billing_error','session_interrupted') AND (delivery_status='pending' OR (delivery_status='failed' AND (next_attempt_at IS NULL OR next_attempt_at<=now())) OR (delivery_status='processing' AND processing_started_at < now() - interval '2 minutes'))
          ORDER BY created_at
          FOR UPDATE SKIP LOCKED LIMIT 25
        )
        UPDATE consultation_session_events e
        SET delivery_status='processing',processing_started_at=now(),delivery_attempts=delivery_attempts+1,last_delivery_error=NULL
        FROM due WHERE e.id=due.id
        RETURNING e.id,e.session_id,e.event_type`);
      events=claimed.rows;
      await client.query("COMMIT");
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
    let delivered=0,failed=0;
    for(const event of events){
      try{
        const result=await this.db.query<{provider_room_id:string|null}>(
          "SELECT provider_room_id FROM consultation_coin_sessions WHERE id=$1",[event.session_id]);
        const roomId=result.rows[0]?.provider_room_id;
        if(roomId){
          const accessKey=process.env.KPFJ_100MS_ACCESS_KEY,secret=process.env.KPFJ_100MS_APP_SECRET;
          if(!accessKey||!secret)throw new Error("100ms management credentials are not configured");
          const response=await fetch("https://api.100ms.live/v2/active-rooms/"+encodeURIComponent(roomId)+"/end-room",{
            method:"POST",
            headers:{Authorization:"Bearer "+managementToken(accessKey,secret),"Content-Type":"application/json"},
            body:JSON.stringify({reason:event.event_type==="session_interrupted"?"Consultation ended by a participant":"Consultation wallet balance exhausted",lock:true}),
            signal:AbortSignal.timeout(10000),
          });
          // A room with no active session is already disconnected; 404 is therefore reconciled as stopped.
          if(!response.ok&&response.status!==404)throw new Error("100ms end-room request returned HTTP "+response.status);
        }
        await this.db.query(
          "UPDATE consultation_session_events SET delivery_status='delivered',processing_started_at=NULL,next_attempt_at=NULL,delivered_at=now(),last_delivery_error=NULL WHERE id=$1 AND delivery_status='processing'",
          [event.id]);
        delivered++;
      }catch(error){
        const message=error instanceof Error?error.message:"Unknown provider stop failure";
        await this.db.query(
          "UPDATE consultation_session_events SET delivery_status='failed',processing_started_at=NULL,next_attempt_at=now()+make_interval(secs => LEAST(900,30 * power(2,LEAST(delivery_attempts,5))::int)),last_delivery_error=$2 WHERE id=$1 AND delivery_status='processing'",
          [event.id,message.slice(0,500)]);
        failed++;
      }
    }
    return {claimed:events.length,delivered,failed};
  }
}
