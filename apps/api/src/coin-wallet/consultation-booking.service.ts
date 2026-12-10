import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { parseStrictIsoDateTime } from "../strict-iso-date-time";

type CreateInput = { serviceId?: unknown; panditProfileId?: unknown; consultationMode?: unknown; customerNotes?: unknown; scheduledAt?: unknown; timezone?: unknown };
type RateRow = {
  id:string; pricing_method:"per_minute"|"fixed_duration"; price_paise:string;
  fixed_duration_minutes:number|null; max_slot_duration_minutes?:number|null; consultation_mode:string;
};
@Injectable()
export class ConsultationBookingService {
  constructor(private readonly db:DatabaseService) {}

  async create(customerId:string,input:CreateInput) {
    const serviceId=typeof input.serviceId==="string"?input.serviceId:"";
    const panditId=typeof input.panditProfileId==="string"?input.panditProfileId:"";
    const mode=typeof input.consultationMode==="string"?input.consultationMode:"";
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if(!uuid.test(serviceId)) throw new BadRequestException("A valid service is required.");
    if(!uuid.test(panditId)) throw new BadRequestException("Choose a verified Pandit.");
    if(!["video","audio","chat"].includes(mode)) throw new BadRequestException("Consultation mode must be video, audio or chat.");
    const notes=typeof input.customerNotes==="string"?input.customerNotes.trim().slice(0,2000):"";
    const timezoneInput=typeof input.timezone==="string"?input.timezone.trim():"";
    if(timezoneInput.length>80)throw new BadRequestException("Customer timezone is too long.");
    const timezone=timezoneInput||"Asia/Kolkata";
    try{new Intl.DateTimeFormat("en-US",{timeZone:timezone}).format(new Date());}
    catch{throw new BadRequestException("Provide a valid IANA customer timezone, for example Asia/Kolkata.");}
    let scheduledAt:Date|null=null;
    if(input.scheduledAt!==undefined&&input.scheduledAt!==null&&input.scheduledAt!==""){
      const parsedScheduledAt=parseStrictIsoDateTime(input.scheduledAt);
      if(!parsedScheduledAt) throw new BadRequestException("Scheduled date and time must be a valid ISO-8601 timestamp with Z or an explicit UTC offset.");
      scheduledAt=parsedScheduledAt;
      if(scheduledAt.getTime()<=Date.now()) throw new BadRequestException("Choose a future consultation time.");
    }

    const client=await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const service=await client.query<{id:string;name:string}>(
        `SELECT s.id,s.name
         FROM services s
         JOIN pandit_services ps ON ps.service_id=s.id AND ps.pandit_profile_id=$2 AND ps.is_active=true
         JOIN pandit_profiles p ON p.id=ps.pandit_profile_id AND p.verification_status='active'
         WHERE s.id=$1 AND s.is_published=true
         FOR SHARE OF s FOR UPDATE OF p`,[serviceId,panditId]);
      if(!service.rows[0]) throw new NotFoundException("This published service is not currently offered by the selected active Pandit.");

      const rate=await client.query<RateRow>(
        `SELECT id,pricing_method,price_paise,fixed_duration_minutes,max_slot_duration_minutes,consultation_mode
         FROM consultation_inr_rates
         WHERE service_id=$1 AND consultation_mode=$2 AND is_active=true
           AND (pandit_profile_id=$3 OR pandit_profile_id IS NULL)
         ORDER BY (pandit_profile_id IS NOT NULL) DESC
         LIMIT 1 FOR SHARE`,[serviceId,mode,panditId]);
      const selected=rate.rows[0];
      if(!selected) throw new ConflictException("इस सेवा और Pandit के लिए चुना गया consultation mode अभी उपलब्ध नहीं है।");
      const pricePaise=Number(selected.price_paise);
      if(!Number.isSafeInteger(pricePaise)||pricePaise<=0) throw new ConflictException("Configured INR consultation price is invalid.");
      if(selected.pricing_method==="fixed_duration"&&(!Number.isSafeInteger(selected.fixed_duration_minutes)||!selected.fixed_duration_minutes||selected.fixed_duration_minutes<=0))
        throw new ConflictException("Configured fixed consultation duration is invalid.");
      if(selected.pricing_method==="fixed_duration")
        throw new ConflictException("Fixed-duration consultation bookings are not available yet; upfront debit, unused-time refunds and disconnect rules need approval.");
      let slotDurationMinutes:number|null=null;
      let providerTimezone:string|null=null;
      if(scheduledAt){
        if(!Number.isSafeInteger(selected.max_slot_duration_minutes)||!selected.max_slot_duration_minutes||selected.max_slot_duration_minutes<1||selected.max_slot_duration_minutes>1440)
          throw new ConflictException("This rate is not eligible for scheduled booking until Admin configures its maximum slot duration.");
        slotDurationMinutes=selected.max_slot_duration_minutes;
        const tz=await client.query<{timezone:string}>("SELECT DISTINCT timezone FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true",[panditId]);
        if(tz.rows.length!==1||!tz.rows[0].timezone)throw new ConflictException("Pandit must publish availability in exactly one timezone before a scheduled booking can be requested.");
        providerTimezone=tz.rows[0].timezone;
        try{new Intl.DateTimeFormat("en-US",{timeZone:providerTimezone}).format(new Date());}catch{throw new ConflictException("Pandit's configured availability timezone is invalid.");}
        const available=await client.query(
          `SELECT 1 FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true AND timezone=$4
           AND weekday=EXTRACT(DOW FROM $2::timestamptz AT TIME ZONE $4)::int
           AND $2::timestamptz >= ((($2::timestamptz AT TIME ZONE $4)::date + start_time) AT TIME ZONE $4)
           AND $2::timestamptz + ($3::int * interval '1 minute') <= ((($2::timestamptz AT TIME ZONE $4)::date + end_time) AT TIME ZONE $4) LIMIT 1`,
          [panditId,scheduledAt.toISOString(),slotDurationMinutes,providerTimezone]);
        if(!available.rowCount)throw new ConflictException("The complete consultation duration does not fit inside the Pandit's published availability.");

        // The provider row lock serializes scheduled booking creation with reschedule requests.
        // Pending requests reserve capacity too; unknown legacy durations fail closed.
        const overlapping=await client.query(
          `SELECT id FROM bookings
           WHERE provider_type='pandit' AND pandit_profile_id=$1
             AND scheduled_at IS NOT NULL
             AND status IN ('requested','accepted','scheduled','in_progress')
             AND (slot_duration_minutes IS NULL OR
               (scheduled_at < $2::timestamptz + ($3::int * interval '1 minute')
                AND scheduled_at + (slot_duration_minutes * interval '1 minute') > $2::timestamptz))
           LIMIT 1`,
          [panditId,scheduledAt.toISOString(),slotDurationMinutes]);
        if(overlapping.rowCount)throw new ConflictException("The selected consultation time overlaps another reserved provider slot.");
      }

      const snapshot={
        rateId:selected.id,currency:"INR",pricePaise,priceRupees:pricePaise/100,
        pricingMethod:selected.pricing_method,fixedDurationMinutes:selected.fixed_duration_minutes,
        maxSlotDurationMinutes:selected.max_slot_duration_minutes??null,slotDurationMinutes,providerTimezone,
        consultationMode:mode,serviceId,panditProfileId:panditId,
      };
      const bookingNumber=`KPFJ-${new Date().toISOString().slice(0,10).replace(/-/g,"")}-${randomUUID().replace(/-/g,"").slice(0,10).toUpperCase()}`;
      const created=await client.query<{
        id:string;booking_number:string;status:string;service_id:string;provider_type:string;pandit_profile_id:string;
        consultation_mode:string;scheduled_at:Date|null;created_at:Date;
      }>(
        `INSERT INTO bookings(
          booking_number,customer_id,provider_type,pandit_profile_id,service_id,status,delivery_mode,
          scheduled_at,customer_timezone,amount_paise,currency,customer_notes,
          consultation_mode,inr_rate_id,inr_rate_snapshot,minimum_start_balance_coins,
          coin_rate_id,coin_rate_snapshot,slot_duration_minutes,provider_timezone
         ) VALUES($1,$2,'pandit',$3,$4,'requested','online',$5,$6,0,'INR',$7,$8,$9,$10::jsonb,NULL,NULL,NULL,$11,$12)
        RETURNING id,booking_number,status,service_id,provider_type,pandit_profile_id,consultation_mode,scheduled_at,created_at`,
        [bookingNumber,customerId,panditId,serviceId,scheduledAt,timezone,notes||null,mode,selected.id,JSON.stringify(snapshot),slotDurationMinutes,providerTimezone]);
      const row=created.rows[0];
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'consultation.booking_requested','booking',$2,$3)",
        [customerId,row.id,JSON.stringify({serviceId,panditProfileId:panditId,consultationMode:mode,inrRateSnapshot:snapshot})]);
      await client.query(
        `INSERT INTO consultation_booking_notifications(booking_id,recipient_user_id,event_type,payload)
         SELECT $1,p.user_id,'booking_requested',$2::jsonb
         FROM pandit_profiles p WHERE p.id=$3
         ON CONFLICT(booking_id,recipient_user_id,event_type) DO NOTHING`,
        [row.id,JSON.stringify({bookingNumber:row.booking_number,serviceName:service.rows[0].name,consultationMode:mode}),panditId]);
      await client.query("COMMIT");
      return {
        id:row.id,bookingNumber:row.booking_number,status:row.status,serviceId:row.service_id,
        providerType:row.provider_type,panditProfileId:row.pandit_profile_id,consultationMode:row.consultation_mode,
        currency:"INR",rateSnapshot:snapshot,scheduledAt:row.scheduled_at,createdAt:row.created_at,
        message:"Consultation request submitted. The displayed INR price is saved with this booking; billing starts only after Pandit acceptance and a supported INR session is started.",
      };
    } catch(error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async cancelRequested(customerId:string,bookingId:string) {
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if(!uuid.test(bookingId)) throw new BadRequestException("Invalid booking ID.");
    const client=await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const found=await client.query<{
        id:string;booking_number:string;status:string;customer_id:string;
        provider_type:string|null;pandit_profile_id:string|null;jyotishi_profile_id:string|null;
        professional_user_id:string|null;
      }>(
        `SELECT b.id,b.booking_number,b.status,b.customer_id,b.provider_type,
          b.pandit_profile_id,b.jyotishi_profile_id,p.user_id AS professional_user_id
         FROM bookings b
         LEFT JOIN pandit_profiles p ON p.id=b.pandit_profile_id
         WHERE b.id=$1 AND b.customer_id=$2
         FOR UPDATE OF b`,[bookingId,customerId]);
      const booking=found.rows[0];
      if(!booking) throw new NotFoundException("Consultation booking not found.");
      if(booking.status!=="requested") throw new ConflictException("Only a pending booking request can be cancelled directly. Accepted bookings require the cancellation and refund policy workflow.");
      if(booking.provider_type!=="pandit"||!booking.pandit_profile_id||booking.jyotishi_profile_id||!booking.professional_user_id)
        throw new ConflictException("Booking provider identity is incomplete or unsupported; cancellation was not applied.");
      await client.query("UPDATE bookings SET status='cancelled',updated_at=now() WHERE id=$1",[bookingId]);
      await client.query(
        `INSERT INTO consultation_booking_notifications(booking_id,recipient_user_id,event_type,payload)
         VALUES($1,$2,'booking_cancelled',$3::jsonb)
         ON CONFLICT(booking_id,recipient_user_id,event_type) DO NOTHING`,
        [bookingId,booking.professional_user_id,JSON.stringify({bookingNumber:booking.booking_number,reason:"customer_cancelled_pending_request"})]);
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'consultation.booking_cancelled_by_customer','booking',$2,$3)",
        [customerId,bookingId,JSON.stringify({bookingNumber:booking.booking_number,providerType:booking.provider_type,providerProfileId:booking.pandit_profile_id})]);
      await client.query("COMMIT");
      return {success:true,bookingId,status:"cancelled",message:"Pending consultation request cancelled. No session billing was started."};
    } catch(error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async requestReschedule(customerId:string,bookingId:string,input:{scheduledAt?:unknown}){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))throw new BadRequestException("Invalid booking ID.");
    const proposed=parseStrictIsoDateTime(input.scheduledAt);
    if(!proposed)throw new BadRequestException("Proposed consultation time must be a valid ISO-8601 timestamp with Z or an explicit UTC offset.");
    if(proposed.getTime()<=Date.now())throw new BadRequestException("Choose a future consultation time.");
    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      const found=await client.query<{id:string;status:string;booking_number:string;customer_id:string;pandit_profile_id:string|null;provider_type:string|null;pandit_user_id:string|null;scheduled_at:Date|null;slot_duration_minutes:number|null}>(
        `SELECT b.id,b.status,b.booking_number,b.customer_id,b.pandit_profile_id,b.provider_type,p.user_id AS pandit_user_id,b.scheduled_at,b.slot_duration_minutes
         FROM bookings b LEFT JOIN pandit_profiles p ON p.id=b.pandit_profile_id
         WHERE b.id=$1 AND b.customer_id=$2 FOR UPDATE OF b`,[bookingId,customerId]);
      const b=found.rows[0];
      if(!b)throw new NotFoundException("Consultation booking not found.");
      if(b.status!=="accepted"||b.provider_type!=="pandit"||!b.pandit_profile_id||!b.pandit_user_id)throw new ConflictException("Only accepted Pandit consultations can request rescheduling.");
      const session=await client.query("SELECT id FROM consultation_coin_sessions WHERE booking_id=$1 FOR UPDATE",[bookingId]);
      if(session.rowCount)throw new ConflictException("An active or previously started session cannot be rescheduled through this workflow.");
      if(!Number.isSafeInteger(b.slot_duration_minutes)||!b.slot_duration_minutes||b.slot_duration_minutes<1||b.slot_duration_minutes>1440)
        throw new ConflictException("This booking has no valid duration snapshot. Admin must resolve it before rescheduling.");
      await client.query("SELECT id FROM pandit_profiles WHERE id=$1 FOR UPDATE",[b.pandit_profile_id]);
      const tz=await client.query<{timezone:string}>("SELECT DISTINCT timezone FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true",[b.pandit_profile_id]);
      if(tz.rows.length!==1||!tz.rows[0].timezone)throw new ConflictException("Pandit must publish availability in exactly one timezone before rescheduling.");
      const providerTimezone=tz.rows[0].timezone;
      try{new Intl.DateTimeFormat("en-US",{timeZone:providerTimezone}).format(new Date());}catch{throw new ConflictException("Pandit's configured availability timezone is invalid.");}
      const available=await client.query(
        `SELECT 1 FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true AND timezone=$4
         AND weekday=EXTRACT(DOW FROM $2::timestamptz AT TIME ZONE $4)::int
         AND $2::timestamptz >= ((($2::timestamptz AT TIME ZONE $4)::date + start_time) AT TIME ZONE $4)
         AND $2::timestamptz + ($3::int * interval '1 minute') <= ((($2::timestamptz AT TIME ZONE $4)::date + end_time) AT TIME ZONE $4) LIMIT 1`,
        [b.pandit_profile_id,proposed.toISOString(),b.slot_duration_minutes,providerTimezone]);
      if(!available.rowCount)throw new ConflictException("The complete consultation duration does not fit inside the Pandit's published availability.");
      const duplicate=await client.query(
        `SELECT id FROM bookings WHERE provider_type='pandit' AND pandit_profile_id=$1
         AND scheduled_at IS NOT NULL AND status IN ('accepted','scheduled','in_progress') AND id<>$3
         AND (slot_duration_minutes IS NULL OR
           (scheduled_at < $2::timestamptz + ($4::int * interval '1 minute')
            AND scheduled_at + (slot_duration_minutes * interval '1 minute') > $2::timestamptz))
         LIMIT 1 FOR UPDATE`,[b.pandit_profile_id,proposed.toISOString(),bookingId,b.slot_duration_minutes]);
      if(duplicate.rowCount)throw new ConflictException("The proposed consultation overlaps another reserved provider slot or an older booking with unknown duration.");
      const pending=await client.query("SELECT id FROM consultation_reschedule_requests WHERE booking_id=$1 AND status='pending' FOR UPDATE",[bookingId]);
      if(pending.rowCount)throw new ConflictException("A reschedule request is already awaiting a response.");
      const created=await client.query<{id:string}>(
        `INSERT INTO consultation_reschedule_requests(booking_id,requested_by_user_id,requested_by_role,previous_scheduled_at,proposed_scheduled_at,status)
         VALUES($1,$2,'customer',$3,$4,'pending') RETURNING id`,[bookingId,customerId,b.scheduled_at,proposed.toISOString()]);
      await client.query(
        `INSERT INTO consultation_booking_notifications(booking_id,recipient_user_id,event_type,payload)
         VALUES($1,$2,'reschedule_requested',$3::jsonb) ON CONFLICT DO NOTHING`,
        [bookingId,b.pandit_user_id,JSON.stringify({requestId:created.rows[0].id,bookingNumber:b.booking_number,proposedScheduledAt:proposed.toISOString()})]);
      await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'consultation.reschedule_requested','booking',$2,$3)",[customerId,bookingId,JSON.stringify({requestId:created.rows[0].id,previousScheduledAt:b.scheduled_at,proposedScheduledAt:proposed.toISOString()})]);
      await client.query("COMMIT");
      return {success:true,requestId:created.rows[0].id,status:"pending",proposedScheduledAt:proposed.toISOString(),message:"Reschedule request sent to the Pandit. The existing booking time remains unchanged until approval."};
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }

  async list(customerId:string) {
    const result=await this.db.query(
      `SELECT b.id,b.booking_number,b.status,b.service_id,s.name AS service_name,
        b.pandit_profile_id,p.public_name AS pandit_name,b.consultation_mode,
        b.inr_rate_id,b.inr_rate_snapshot,b.currency,b.scheduled_at,b.created_at
       FROM bookings b JOIN services s ON s.id=b.service_id
       LEFT JOIN pandit_profiles p ON p.id=b.pandit_profile_id
       WHERE b.customer_id=$1 AND b.consultation_mode IS NOT NULL
       ORDER BY b.created_at DESC LIMIT 100`,[customerId]);
    return result.rows.map((row)=>({...row,currency:"INR"}));
  }
}
