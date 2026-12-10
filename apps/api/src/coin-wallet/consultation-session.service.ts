import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { resolveBookingProvider } from "./booking-provider-identity.service";

type Actor={kind:"customer"|"pandit";userId:string};
@Injectable()
export class ConsultationSessionService {
  constructor(private readonly db:DatabaseService){}
  async interrupt(actor:Actor,bookingId:string){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))
      throw new BadRequestException("Invalid booking ID.");
    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      const found=await client.query<{
        id:string;customer_id:string;status:string;provider_type:"pandit"|"jyotishi"|null;
        pandit_profile_id:string|null;pandit_user_id:string|null;pandit_status:string|null;
        jyotishi_profile_id:string|null;jyotishi_user_id:string|null;jyotishi_status:string|null;
      }>(
        `SELECT b.id,b.customer_id,b.status,b.provider_type,b.pandit_profile_id,
          pp.user_id AS pandit_user_id,pp.verification_status AS pandit_status,
          b.jyotishi_profile_id,jp.user_id AS jyotishi_user_id,jp.verification_status AS jyotishi_status
         FROM bookings b LEFT JOIN pandit_profiles pp ON pp.id=b.pandit_profile_id
         LEFT JOIN jyotishi_profiles jp ON jp.id=b.jyotishi_profile_id
         WHERE b.id=$1 FOR UPDATE OF b`,[bookingId]);
      const booking=found.rows[0];
      if(!booking)throw new NotFoundException("Consultation booking not found.");
      if(actor.kind==="customer"&&booking.customer_id!==actor.userId)
        throw new ForbiddenException("This consultation does not belong to your account.");
      const provider=resolveBookingProvider({
        booking_id:booking.id,provider_type:booking.provider_type,
        pandit_profile_id:booking.pandit_profile_id,pandit_user_id:booking.pandit_user_id,
        pandit_status:booking.pandit_status,jyotishi_profile_id:booking.jyotishi_profile_id,
        jyotishi_user_id:booking.jyotishi_user_id,jyotishi_status:booking.jyotishi_status,
      });
      if(!provider||provider.providerType!=="pandit")
        throw new ConflictException("Only an explicitly assigned Pandit consultation can be interrupted through this endpoint.");
      if(actor.kind==="pandit"&&provider.userId!==actor.userId)
        throw new ForbiddenException("This consultation is not assigned to your Pandit account.");
      if(booking.status!=="in_progress")
        throw new ConflictException("Only an in-progress consultation can be ended.");
      const session=await client.query<{id:string;status:string;provider_room_id:string|null}>(
        "SELECT s.id,s.status,s.provider_room_id FROM consultation_coin_sessions s WHERE s.booking_id=$1 FOR UPDATE",[bookingId]);
      const active=session.rows[0];
      if(!active||active.status!=="active")
        throw new ConflictException("An active consultation session was not found; no wallet or booking changes were made.");
      const stopReason=actor.kind==="customer"?"customer_ended":"pandit_ended";
      const ended=await client.query(
        `UPDATE consultation_coin_sessions
         SET status='interrupted',stop_reason=$2,ended_at=COALESCE(ended_at,now()),
             version=version+1,updated_at=now()
         WHERE id=$1 AND status='active'`,[active.id,stopReason]);
      if(ended.rowCount!==1)throw new ConflictException("Consultation session changed concurrently; retry after refreshing.");
      const completed=await client.query(
        "UPDATE bookings SET status='completed',updated_at=now() WHERE id=$1 AND status='in_progress'",[bookingId]);
      if(completed.rowCount!==1)throw new ConflictException("Booking state changed concurrently; interruption was rolled back.");
      await client.query(
        `INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload)
         VALUES($1,$2,$3,'session_interrupted',$4,$5::jsonb) ON CONFLICT(event_key) DO NOTHING`,
        [active.id,bookingId,booking.customer_id,"session:"+active.id+":interrupted",
         JSON.stringify({stopReason,actorRole:actor.kind,providerRoomId:active.provider_room_id})]);
      await client.query(
        `INSERT INTO consultation_booking_notifications(booking_id,recipient_user_id,event_type,payload)
         SELECT b.id,recipient.user_id,'consultation_interrupted',$2::jsonb
         FROM bookings b JOIN pandit_profiles p ON p.id=b.pandit_profile_id
         CROSS JOIN LATERAL (SELECT $3::uuid AS user_id UNION SELECT p.user_id) recipient
         WHERE b.id=$1 ON CONFLICT DO NOTHING`,
        [bookingId,JSON.stringify({bookingId,sessionId:active.id,stopReason,endedBy:actor.kind}),booking.customer_id]);
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'consultation.session_interrupted','booking',$2,$3::jsonb)",
        [actor.userId,bookingId,JSON.stringify({sessionId:active.id,stopReason,actorRole:actor.kind,providerRoomId:active.provider_room_id})]);
      await client.query("COMMIT");
      return {success:true,bookingId,sessionId:active.id,status:"interrupted",stopReason,
        message:"Consultation ended. Only elapsed per-minute charges remain debited; no automatic refund was issued. Submit an exceptional refund review if a charge needs investigation."};
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }

  async start(actor:Actor,bookingId:string){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))
      throw new BadRequestException("Invalid booking ID.");
    // A start request must never debit the first minute while the recurring
    // INR billing worker or explicit runtime-policy approval is disabled.
    if(process.env.CONSULTATION_SESSION_START_ENABLED!=="true"||
       process.env.CONSULTATION_BILLING_WORKER_ENABLED!=="true")
      throw new ServiceUnavailableException("INR consultations are not enabled yet. Session start remains disabled until billing, disconnect/refund policy and sandbox verification are approved.");

    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      const found=await client.query<{
        id:string;customer_id:string;provider_type:"pandit"|"jyotishi"|null;
        pandit_profile_id:string|null;pandit_user_id:string|null;pandit_status:string|null;
        jyotishi_profile_id:string|null;jyotishi_user_id:string|null;jyotishi_status:string|null;
        status:string;consultation_mode:string|null;inr_rate_snapshot:Record<string,unknown>|null;
      }>(
        `SELECT b.id,b.customer_id,b.provider_type,b.pandit_profile_id,
          pp.user_id AS pandit_user_id,pp.verification_status AS pandit_status,
          b.jyotishi_profile_id,jp.user_id AS jyotishi_user_id,jp.verification_status AS jyotishi_status,
          b.status,b.consultation_mode,b.inr_rate_snapshot
         FROM bookings b
         LEFT JOIN pandit_profiles pp ON pp.id=b.pandit_profile_id
         LEFT JOIN jyotishi_profiles jp ON jp.id=b.jyotishi_profile_id
         WHERE b.id=$1 FOR UPDATE OF b`,[bookingId]);
      const booking=found.rows[0];
      if(!booking)throw new NotFoundException("Consultation booking not found.");
      if(actor.kind==="customer"&&booking.customer_id!==actor.userId)
        throw new ForbiddenException("This consultation does not belong to your account.");
      const provider=resolveBookingProvider({
        booking_id:booking.id,provider_type:booking.provider_type,
        pandit_profile_id:booking.pandit_profile_id,pandit_user_id:booking.pandit_user_id,
        pandit_status:booking.pandit_status,jyotishi_profile_id:booking.jyotishi_profile_id,
        jyotishi_user_id:booking.jyotishi_user_id,jyotishi_status:booking.jyotishi_status,
      });
      if(!provider)throw new ConflictException("A consultation session requires an explicitly assigned professional.");
      if(provider.providerType!=="pandit")
        throw new ConflictException("Jyotishi session billing and transport are not enabled; this booking cannot start yet.");
      if(actor.kind==="pandit"&&provider.userId!==actor.userId)
        throw new ForbiddenException("This consultation is not assigned to your Pandit account.");
      if(provider.status!=="active")
        throw new ForbiddenException("Consultation cannot start because the assigned Pandit is not active.");
      if(!booking.pandit_profile_id)
        throw new ConflictException("Pandit booking is missing its professional profile reference.");
      if(booking.status!=="accepted")
        throw new ConflictException("Only an accepted consultation booking can be started.");
      if(!booking.consultation_mode)
        throw new ConflictException("This booking has no valid consultation mode.");
      if(booking.consultation_mode!=="chat"){
        if(process.env.KPFJ_100MS_CALLS_ENABLED!=="true")
          throw new ServiceUnavailableException("Video/audio consultations are disabled until the dedicated 100ms environment and sandbox verification are approved.");
        const rolePrefix=booking.consultation_mode.toUpperCase();
        const required=["KPFJ_100MS_ACCESS_KEY","KPFJ_100MS_APP_SECRET","KPFJ_100MS_TEMPLATE_ID","KPFJ_100MS_WEBHOOK_SECRET",
          "KPFJ_100MS_CUSTOMER_"+rolePrefix+"_ROLE","KPFJ_100MS_PANDIT_"+rolePrefix+"_ROLE"];
        if(required.some((key)=>!process.env[key]))
          throw new ServiceUnavailableException("100ms credentials, webhook secret, template and participant roles must be configured before video/audio sessions can start.");
      }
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

      const wallet=await client.query<{id:string;balance_paise:string}>(
        "SELECT id,balance_paise FROM inr_wallets WHERE customer_id=$1 FOR UPDATE",[booking.customer_id]);
      const walletRow=wallet.rows[0];
      const required=BigInt(Number(snapshot.pricePaise));
      const balance=BigInt(walletRow?.balance_paise??"0");
      if(balance<required)
        throw new ConflictException("INR Wallet balance is insufficient for the first consultation minute. Please recharge before starting.");

      const session=await client.query<{id:string;started_at:Date|string}>(
        `INSERT INTO consultation_coin_sessions
          (booking_id,customer_id,provider_type,pandit_profile_id,consultation_mode,rate_snapshot,inr_rate_snapshot,
           status,started_at,last_billed_at)
         VALUES($1,$2,'pandit',$3,$4,NULL,$5::jsonb,'active',now(),now())
         RETURNING id,started_at`,
        [bookingId,booking.customer_id,booking.pandit_profile_id,booking.consultation_mode,JSON.stringify(snapshot)]);
      // Reserve/pay the first minute in the same transaction as session creation.
      // This prevents concurrent sessions from spending the same initial wallet balance.
      const balanceAfterInitialMinute=balance-required;
      await client.query(
        "UPDATE inr_wallets SET balance_paise=$1,version=version+1,updated_at=now() WHERE id=$2",
        [balanceAfterInitialMinute.toString(),walletRow!.id]);
      await client.query(
        `INSERT INTO inr_wallet_transactions
          (wallet_id,customer_id,direction,reason,amount_paise,balance_after_paise,
           booking_id,idempotency_key,metadata)
         VALUES($1,$2,'debit','consultation_minute',$3,$4,$5,$6,$7::jsonb)`,
        [walletRow!.id,booking.customer_id,required.toString(),balanceAfterInitialMinute.toString(),bookingId,
          "consultation:"+session.rows[0].id+":minute:initial",
          JSON.stringify({sessionId:session.rows[0].id,period:"initial_minute",pricingMethod:"per_minute"})]);
      await client.query(
        "UPDATE bookings SET status='in_progress',updated_at=now() WHERE id=$1 AND status='accepted'",
        [bookingId]);
      await client.query("COMMIT");
      return {
        sessionId:session.rows[0].id,bookingId,status:"active",startedAt:session.rows[0].started_at,
        currency:"INR",pricingMethod:"per_minute",pricePaise:Number(snapshot.pricePaise),
        priceRupees:Number(snapshot.pricePaise)/100,
        message:"The first INR minute is charged when the consultation starts. Further minutes are charged from the wallet as they are completed; the session stops when the next minute is not funded.",
      };
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }
}
