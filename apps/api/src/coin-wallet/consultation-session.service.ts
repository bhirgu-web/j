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
    try {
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
      if(!booking.inr_rate_snapshot)
        throw new ConflictException("Legacy coin-priced bookings cannot start. Please create a booking with an active INR consultation rate.");
      const snapshot=booking.inr_rate_snapshot;
      if(snapshot.currency!=="INR"||!Number.isSafeInteger(snapshot.pricePaise)||Number(snapshot.pricePaise)<=0)
        throw new ConflictException("The saved INR consultation price needs reconciliation.");
      if(snapshot.pricingMethod==="fixed_duration")
        throw new ConflictException("Fixed-duration sessions remain disabled until upfront debit, unused-time refund and disconnect rules are implemented.");
      throw new ConflictException("INR booking is ready, but INR session billing and transport enforcement are not enabled yet. No session has been started or wallet amount debited.");
    } catch(error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }
}
