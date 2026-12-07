import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

type Actor={kind:"customer"|"pandit";userId:string};
@Injectable()
export class ConsultationSessionService {
  constructor(private readonly db:DatabaseService){}
  async start(actor:Actor,bookingId:string){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))throw new BadRequestException("Invalid booking ID.");
    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      const found=await client.query<{
        id:string;customer_id:string;pandit_profile_id:string;pandit_user_id:string;
        pandit_status:string;status:string;scheduled_at:Date|null;consultation_mode:string|null;
        minimum_start_balance_coins:string|null;coin_rate_snapshot:Record<string,unknown>|null;inr_rate_snapshot:Record<string,unknown>|null;
      }>(
        `SELECT b.id,b.customer_id,b.pandit_profile_id,p.user_id AS pandit_user_id,
          p.verification_status AS pandit_status,b.status,b.scheduled_at,b.consultation_mode,
          b.minimum_start_balance_coins,b.coin_rate_snapshot,b.inr_rate_snapshot
         FROM bookings b JOIN pandit_profiles p ON p.id=b.pandit_profile_id
         WHERE b.id=$1 FOR UPDATE OF b,p`,[bookingId]);
      const booking=found.rows[0];
      if(!booking)throw new NotFoundException("Consultation booking not found.");
      if(actor.kind==="customer"&&booking.customer_id!==actor.userId)throw new ForbiddenException("This consultation does not belong to your account.");
      if(actor.kind==="pandit"&&booking.pandit_user_id!==actor.userId)throw new ForbiddenException("This consultation is not assigned to your Pandit account.");
      if(booking.pandit_status!=="active")throw new ForbiddenException("Consultation cannot start because the assigned Pandit is not active.");
      if(!booking.consultation_mode)throw new ConflictException("This booking has no valid consultation mode.");
      if(booking.inr_rate_snapshot){
        const snapshot=booking.inr_rate_snapshot;
        if(snapshot.currency!=="INR"||!Number.isSafeInteger(snapshot.pricePaise)||Number(snapshot.pricePaise)<=0)
          throw new ConflictException("The saved INR consultation price needs reconciliation.");
        if(snapshot.pricingMethod==="fixed_duration")
          throw new ConflictException("Fixed-duration sessions remain disabled until upfront debit, unused-time refund and disconnect rules are implemented.");
        throw new ConflictException("INR booking is ready, but INR session billing and transport enforcement are not enabled yet. No session has been started or wallet amount debited.");
      }
      throw new ConflictException("Legacy coin-priced bookings cannot start. Please create a booking with an active INR consultation rate.");
      if(booking.coin_rate_snapshot.billingUnit!=="per_minute")throw new ConflictException("This consultation billing unit is not yet supported for live sessions. Configure per_minute billing before starting.");
      if(booking.status==="in_progress"){
        const active=await client.query<{id:string;started_at:Date;status:string}>(
          "SELECT id,started_at,status FROM consultation_coin_sessions WHERE booking_id=$1 AND status='active' FOR UPDATE",[bookingId]);
        if(active.rows[0]){
          await client.query("COMMIT");
          return {success:true,bookingId,sessionId:active.rows[0].id,status:"active",startedAt:active.rows[0].started_at,duplicate:true,message:"Consultation session पहले से active है।"};
        }
        throw new ConflictException("Booking is in progress but its session needs reconciliation. No second session was created.");
      }
      if(booking.status!=="accepted")throw new ConflictException("Only an accepted consultation booking can be started.");
      if(booking.scheduled_at&&booking.scheduled_at.getTime()>Date.now())throw new ConflictException("This consultation is scheduled for a later time and cannot start yet.");
      const prior=await client.query<{id:string;status:string}>(
        "SELECT id,status FROM consultation_coin_sessions WHERE booking_id=$1 FOR UPDATE",[bookingId]);
      if(prior.rows[0])throw new ConflictException("A session already exists for this booking. Contact support for reconciliation; it cannot be restarted automatically.");
      const wallet=await client.query<{id:string;balance_coins:string}>(
        "SELECT id,balance_coins FROM coin_wallets WHERE customer_id=$1 FOR UPDATE",[booking.customer_id]);
      const balance=BigInt(wallet.rows[0]?.balance_coins??"0");
      const minimum=BigInt(booking.minimum_start_balance_coins);
      if(balance<minimum)throw new ConflictException(`Insufficient coins. At least ${minimum.toString()} coins are required to start this consultation.`);
      const inserted=await client.query<{id:string;started_at:Date}>(
        `INSERT INTO consultation_coin_sessions(
          booking_id,customer_id,pandit_profile_id,consultation_mode,rate_snapshot,status,started_at,last_billed_at
        ) VALUES($1,$2,$3,$4,$5::jsonb,'active',now(),now())
        RETURNING id,started_at`,
        [bookingId,booking.customer_id,booking.pandit_profile_id,booking.consultation_mode,JSON.stringify(booking.coin_rate_snapshot)]);
      await client.query("UPDATE bookings SET status='in_progress',updated_at=now() WHERE id=$1 AND status='accepted'",[bookingId]);
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'consultation.session_started','booking',$2,$3)",
        [actor.userId,bookingId,JSON.stringify({sessionId:inserted.rows[0].id,mode:booking.consultation_mode,startedBy:actor.kind,minimumStartBalanceCoins:minimum.toString()})]);
      await client.query("COMMIT");
      return {success:true,bookingId,sessionId:inserted.rows[0].id,status:"active",startedAt:inserted.rows[0].started_at,duplicate:false,message:"Consultation session record बन गया है। कोई coin अभी debit नहीं हुआ; live call/chat transport और notification delivery अलग operational setup पर निर्भर हैं।"};
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }
}
