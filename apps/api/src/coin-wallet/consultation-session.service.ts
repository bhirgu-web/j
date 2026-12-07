import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

type Actor={kind:"customer"|"pandit";userId:string};
@Injectable()
export class ConsultationSessionService {
  constructor(private readonly db:DatabaseService){}
  async start(actor:Actor,bookingId:string){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))
      throw new BadRequestException("Invalid booking ID.");
    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      const found=await client.query<{
        id:string;customer_id:string;pandit_profile_id:string;pandit_user_id:string;
        pandit_status:string;status:string;consultation_mode:string|null;
        inr_rate_snapshot:Record<string,unknown>|null;
      }>(
        `SELECT b.id,b.customer_id,b.pandit_profile_id,p.user_id AS pandit_user_id,
          p.verification_status AS pandit_status,b.status,b.consultation_mode,b.inr_rate_snapshot
         FROM bookings b JOIN pandit_profiles p ON p.id=b.pandit_profile_id
         WHERE b.id=$1 FOR UPDATE OF b,p`,[bookingId]);
      const booking=found.rows[0];
      if(!booking)throw new NotFoundException("Consultation booking not found.");
      if(actor.kind==="customer"&&booking.customer_id!==actor.userId)
        throw new ForbiddenException("This consultation does not belong to your account.");
      if(actor.kind==="pandit"&&booking.pandit_user_id!==actor.userId)
        throw new ForbiddenException("This consultation is not assigned to your Pandit account.");
      if(booking.pandit_status!=="active")
        throw new ForbiddenException("Consultation cannot start because the assigned Pandit is not active.");
      if(booking.status!=="accepted")
        throw new ConflictException("Only an accepted consultation booking can be started.");
      if(!booking.consultation_mode)
        throw new ConflictException("This booking has no valid consultation mode.");
      const snapshot=booking.inr_rate_snapshot;
      if(!snapshot)
        throw new ConflictException("Legacy coin-priced bookings cannot start through the INR consultation flow.");
      if(snapshot.currency!=="INR"||!Number.isSafeInteger(snapshot.pricePaise)||Number(snapshot.pricePaise)<=0)
        throw new ConflictException("The saved INR consultation price needs reconciliation.");
      if(snapshot.pricingMethod==="fixed_duration")
        throw new ConflictException("Fixed-duration sessions remain disabled until upfront debit, unused-time refund and disconnect rules are implemented.");
      if(snapshot.pricingMethod!=="per_minute")
        throw new ConflictException("Unsupported INR consultation pricing method.");

      const existing=await client.query<{id:string;status:string}>(
        "SELECT id,status FROM consultation_coin_sessions WHERE booking_id=$1 FOR UPDATE",[bookingId]);
      if(existing.rows[0])
        throw new ConflictException("A consultation session record already exists for this booking. It requires reconciliation and cannot be restarted.");

      const wallet=await client.query<{balance_paise:string}>(
        "SELECT balance_paise FROM inr_wallets WHERE customer_id=$1 FOR UPDATE",[booking.customer_id]);
      const required=BigInt(Number(snapshot.pricePaise));
      const balance=BigInt(wallet.rows[0]?.balance_paise??"0");
      if(balance<required)
        throw new ConflictException("INR Wallet balance is insufficient for the first consultation minute. Please recharge before starting.");

      const session=await client.query<{id:string;started_at:Date|string}>(
        `INSERT INTO consultation_coin_sessions
          (booking_id,customer_id,pandit_profile_id,consultation_mode,rate_snapshot,inr_rate_snapshot,
           status,started_at,last_billed_at)
         VALUES($1,$2,$3,$4,NULL,$5::jsonb,'active',now(),now())
         RETURNING id,started_at`,
        [bookingId,booking.customer_id,booking.pandit_profile_id,booking.consultation_mode,JSON.stringify(snapshot)]);
      await client.query(
        "UPDATE bookings SET status='in_progress',updated_at=now() WHERE id=$1 AND status='accepted'",
        [bookingId]);
      await client.query(
        `INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload)
         VALUES($1,$2,$3,'session_started',$4,$5::jsonb) ON CONFLICT(event_key) DO NOTHING`,
        [session.rows[0].id,bookingId,booking.customer_id,"session:"+session.rows[0].id+":started",
          JSON.stringify({currency:"INR",pricingMethod:"per_minute",pricePaise:Number(snapshot.pricePaise),consultationMode:booking.consultation_mode})]);
      await client.query("COMMIT");
      return {
        sessionId:session.rows[0].id,bookingId,status:"active",startedAt:session.rows[0].started_at,
        currency:"INR",pricingMethod:"per_minute",pricePaise:Number(snapshot.pricePaise),
        priceRupees:Number(snapshot.pricePaise)/100,
        message:"Consultation started. INR wallet is billed for each completed minute; the session stops when the next minute is not funded.",
      };
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }
}
