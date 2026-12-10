import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { QueryResultRow } from "pg";
import { DatabaseService } from "../database/database.service";

type RateInput = {
  serviceId?: unknown; panditProfileId?: unknown; consultationMode?: unknown;
  pricingMethod?: unknown; pricePaise?: unknown; fixedDurationMinutes?: unknown; maxSlotDurationMinutes?: unknown; isActive?: unknown;
};
type RateRow = QueryResultRow & {
  id:string; service_id:string; pandit_profile_id:string|null; consultation_mode:string;
  pricing_method:"per_minute"|"fixed_duration"; price_paise:string|number;
  fixed_duration_minutes:number|null; max_slot_duration_minutes:number|null; is_active:boolean; created_at:Date|string; updated_at:Date|string;
};

@Injectable()
export class ConsultationInrRateAdminService {
  constructor(private readonly database:DatabaseService) {}

  private parse(input:RateInput, partial=false):Record<string,unknown> {
    const out:Record<string,unknown>={};
    const uuid=(value:unknown)=>{
      if(typeof value!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
        throw new BadRequestException("A valid UUID is required.");
      return value;
    };
    if(!partial||input.serviceId!==undefined) out.service_id=uuid(input.serviceId);
    if(!partial||input.panditProfileId!==undefined) {
      out.pandit_profile_id=input.panditProfileId===undefined||input.panditProfileId===null||input.panditProfileId===""
        ?null:uuid(input.panditProfileId);
    }
    if(!partial||input.consultationMode!==undefined) {
      if(!["video","audio","chat"].includes(String(input.consultationMode)))
        throw new BadRequestException("Consultation mode must be video, audio or chat.");
      out.consultation_mode=input.consultationMode;
    }
    if(!partial||input.pricingMethod!==undefined) {
      if(!["per_minute","fixed_duration"].includes(String(input.pricingMethod)))
        throw new BadRequestException("Pricing method must be per_minute or fixed_duration.");
      out.pricing_method=input.pricingMethod;
    }
    if(!partial||input.pricePaise!==undefined) {
      if(typeof input.pricePaise!=="number"||!Number.isSafeInteger(input.pricePaise)||input.pricePaise<=0)
        throw new BadRequestException("Price must be a positive integer number of paise.");
      out.price_paise=input.pricePaise;
    }
    const method=(out.pricing_method??input.pricingMethod) as string|undefined;
    if(method==="per_minute") {
      if(input.fixedDurationMinutes!==undefined&&input.fixedDurationMinutes!==null)
        throw new BadRequestException("Per-minute pricing cannot have a fixed duration.");
      if(!partial||input.pricingMethod!==undefined||input.fixedDurationMinutes!==undefined)
        out.fixed_duration_minutes=null;
    } else if(method==="fixed_duration") {
      if(!partial||input.pricingMethod!==undefined||input.fixedDurationMinutes!==undefined) {
        const duration=input.fixedDurationMinutes;
        if(typeof duration!=="number"||!Number.isSafeInteger(duration)||duration<=0||duration>1440)
          throw new BadRequestException("Fixed duration must be a whole number from 1 to 1440 minutes.");
        out.fixed_duration_minutes=duration;
      }
    } else if(partial&&input.fixedDurationMinutes!==undefined) {
      const duration=input.fixedDurationMinutes;
      if(duration!==null&&(typeof duration!=="number"||!Number.isSafeInteger(duration)||duration<=0||duration>1440))
        throw new BadRequestException("Fixed duration must be a whole number from 1 to 1440 minutes.");
      out.fixed_duration_minutes=duration;
    }
    if(input.maxSlotDurationMinutes!==undefined) {
      const duration=input.maxSlotDurationMinutes;
      if(duration!==null&&(typeof duration!=="number"||!Number.isSafeInteger(duration)||duration<1||duration>1440))
        throw new BadRequestException("Maximum slot duration must be null or a whole number from 1 to 1440 minutes.");
      out.max_slot_duration_minutes=duration;
    } else if(!partial) out.max_slot_duration_minutes=null;
    if(input.isActive!==undefined) {
      if(typeof input.isActive!=="boolean")throw new BadRequestException("isActive must be boolean.");
      out.is_active=input.isActive;
    } else if(!partial) out.is_active=false;
    const active=out.is_active??input.isActive;
    const maxDuration=out.max_slot_duration_minutes??(input.maxSlotDurationMinutes===undefined?undefined:input.maxSlotDurationMinutes);
    const pricing=out.pricing_method??input.pricingMethod;
    if(active===true&&pricing==="per_minute"&&!(typeof maxDuration==="number"&&Number.isSafeInteger(maxDuration)&&maxDuration>=1&&maxDuration<=1440))
      throw new BadRequestException("An active per-minute rate requires an Admin-configured maximum slot duration.");
    if(pricing==="fixed_duration"&&input.maxSlotDurationMinutes!==undefined&&input.maxSlotDurationMinutes!==null)
      throw new BadRequestException("Fixed-duration rates use fixedDurationMinutes, not maxSlotDurationMinutes.");
    return out;
  }

  private shape(r:RateRow) {
    const paise=Number(r.price_paise);
    return {
      id:r.id,serviceId:r.service_id,panditProfileId:r.pandit_profile_id,
      consultationMode:r.consultation_mode,pricingMethod:r.pricing_method,
      pricePaise:paise,priceRupees:paise/100,fixedDurationMinutes:r.fixed_duration_minutes,maxSlotDurationMinutes:r.max_slot_duration_minutes,
      isActive:r.is_active,createdAt:r.created_at,updatedAt:r.updated_at,
    };
  }

  async listOptions() {
    const [services,pandits]=await Promise.all([
      this.database.query<QueryResultRow & {id:string;name:string;slug:string;is_published:boolean}>(
        "SELECT id,name,slug,is_published FROM services ORDER BY name ASC"),
      this.database.query<QueryResultRow & {id:string;public_name:string;verification_status:string}>(
        "SELECT id,public_name,verification_status FROM pandit_profiles WHERE verification_status IN ('verified','active') ORDER BY public_name ASC"),
    ]);
    return {
      services:services.rows.map(x=>({id:x.id,name:x.name,slug:x.slug,isPublished:x.is_published})),
      pandits:pandits.rows.map(x=>({id:x.id,publicName:x.public_name,status:x.verification_status})),
    };
  }

  async list() {
    const r=await this.database.query<RateRow>(
      "SELECT id,service_id,pandit_profile_id,consultation_mode,pricing_method,price_paise,fixed_duration_minutes,max_slot_duration_minutes,is_active,created_at,updated_at FROM consultation_inr_rates ORDER BY created_at DESC");
    return r.rows.map(x=>this.shape(x));
  }

  async create(actorId:string,input:RateInput) {
    const v=this.parse(input);
    try {
      const r=await this.database.query<RateRow>(
        `INSERT INTO consultation_inr_rates(service_id,pandit_profile_id,consultation_mode,pricing_method,price_paise,fixed_duration_minutes,max_slot_duration_minutes,is_active,created_by,updated_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)
         RETURNING id,service_id,pandit_profile_id,consultation_mode,pricing_method,price_paise,fixed_duration_minutes,max_slot_duration_minutes,is_active,created_at,updated_at`,
        [v.service_id,v.pandit_profile_id,v.consultation_mode,v.pricing_method,v.price_paise,v.fixed_duration_minutes,v.max_slot_duration_minutes,v.is_active,actorId]);
      await this.audit(actorId,r.rows[0].id,"consultation_inr_rate.created",v);
      return this.shape(r.rows[0]);
    } catch(e) {
      if((e as {code?:string}).code==="23503")throw new BadRequestException("Selected service or Pandit profile does not exist.");
      if((e as {code?:string}).code==="23505")throw new ConflictException("A rate already exists for this service, Pandit and consultation mode. Edit the existing rate instead.");
      throw e;
    }
  }

  async update(actorId:string,id:string,input:RateInput) {
    if(!/^[0-9a-f-]{36}$/i.test(id))throw new BadRequestException("Invalid rate ID.");
    const v=this.parse(input,true);
    if(!Object.keys(v).length)throw new BadRequestException("Provide at least one field to update.");
    const cols=Object.keys(v),params=cols.map(k=>v[k]);params.push(actorId,id);
    try {
      const r=await this.database.query<RateRow>(
        `UPDATE consultation_inr_rates SET ${cols.map((k,i)=>`${k}=$${i+1}`).join(",")},updated_by=$${params.length-1},updated_at=now()
         WHERE id=$${params.length}
         RETURNING id,service_id,pandit_profile_id,consultation_mode,pricing_method,price_paise,fixed_duration_minutes,max_slot_duration_minutes,is_active,created_at,updated_at`,params);
      if(!r.rows[0])throw new NotFoundException("INR consultation rate not found.");
      await this.audit(actorId,id,"consultation_inr_rate.updated",v);
      return this.shape(r.rows[0]);
    } catch(e) {
      if((e as {code?:string}).code==="23503")throw new BadRequestException("Selected service or Pandit profile does not exist.");
      if((e as {code?:string}).code==="23505")throw new ConflictException("A rate already exists for this service, Pandit and consultation mode. Edit the existing rate instead.");
      throw e;
    }
  }

  private async audit(actor:string,id:string,action:string,metadata:Record<string,unknown>) {
    await this.database.query(
      "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,'consultation_inr_rate',$3,$4::jsonb)",
      [actor,action,id,JSON.stringify(metadata)]);
  }
}
