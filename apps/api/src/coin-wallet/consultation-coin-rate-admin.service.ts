import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { QueryResultRow } from "pg";
import { DatabaseService } from "../database/database.service";

type RateInput = { serviceId?: unknown; panditProfileId?: unknown; consultationMode?: unknown; billingUnit?: unknown; coinsPerUnit?: unknown; minimumStartBalanceCoins?: unknown; isActive?: unknown };
type RateRow = QueryResultRow & { id:string; service_id:string; pandit_profile_id:string|null; consultation_mode:string; billing_unit:string; coins_per_unit:string|number; minimum_start_balance_coins:string|number; warning_before_end_seconds:number; is_active:boolean; created_at:Date|string; updated_at:Date|string };

@Injectable()
export class ConsultationCoinRateAdminService {
  constructor(private readonly database:DatabaseService) {}
  private parse(input:RateInput, partial=false):Record<string,unknown>{
    const out:Record<string,unknown>={};
    const uuid=(value:unknown,nullable=false)=>{if(nullable&&value===null)return null;if(typeof value!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))throw new BadRequestException("A valid UUID is required.");return value;};
    if(!partial||input.serviceId!==undefined)out.service_id=uuid(input.serviceId);
    if(!partial||input.panditProfileId!==undefined)out.pandit_profile_id=input.panditProfileId===undefined||input.panditProfileId===null||input.panditProfileId===""?null:uuid(input.panditProfileId);
    if(!partial||input.consultationMode!==undefined){if(!["video","audio","chat"].includes(String(input.consultationMode)))throw new BadRequestException("Consultation mode must be video, audio or chat.");out.consultation_mode=input.consultationMode;}
    if(!partial||input.billingUnit!==undefined){const unit=typeof input.billingUnit==="string"?input.billingUnit.trim():"";if(!/^[a-z][a-z0-9_]{1,39}$/.test(unit))throw new BadRequestException("Billing unit must be a short identifier such as per_minute.");out.billing_unit=unit;}
    for(const [key,col] of [["coinsPerUnit","coins_per_unit"],["minimumStartBalanceCoins","minimum_start_balance_coins"]] as const){if(!partial||input[key]!==undefined){const value=input[key];if(typeof value!=="number"||!Number.isSafeInteger(value)||value<=0)throw new BadRequestException(`${key} must be a positive whole number.`);out[col]=value;}}
    if(input.isActive!==undefined){if(typeof input.isActive!=="boolean")throw new BadRequestException("isActive must be boolean.");out.is_active=input.isActive;}else if(!partial)out.is_active=false;
    return out;
  }
  private shape(r:RateRow){return {id:r.id,serviceId:r.service_id,panditProfileId:r.pandit_profile_id,consultationMode:r.consultation_mode,billingUnit:r.billing_unit,coinsPerUnit:Number(r.coins_per_unit),minimumStartBalanceCoins:Number(r.minimum_start_balance_coins),warningBeforeEndSeconds:r.warning_before_end_seconds,isActive:r.is_active,createdAt:r.created_at,updatedAt:r.updated_at};}
  async listOptions(){
    const [services,pandits]=await Promise.all([
      this.database.query<QueryResultRow & {id:string;name:string;slug:string;is_published:boolean}>(`SELECT id,name,slug,is_published FROM services ORDER BY name ASC`),
      this.database.query<QueryResultRow & {id:string;public_name:string;verification_status:string}>(`SELECT id,public_name,verification_status FROM pandit_profiles WHERE verification_status IN ('verified','active') ORDER BY public_name ASC`)
    ]);
    return {services:services.rows.map(x=>({id:x.id,name:x.name,slug:x.slug,isPublished:x.is_published})),pandits:pandits.rows.map(x=>({id:x.id,publicName:x.public_name,status:x.verification_status}))};
  }
  async list(){const r=await this.database.query<RateRow>(`SELECT id,service_id,pandit_profile_id,consultation_mode,billing_unit,coins_per_unit,minimum_start_balance_coins,warning_before_end_seconds,is_active,created_at,updated_at FROM consultation_coin_rates ORDER BY created_at DESC`);return r.rows.map(x=>this.shape(x));}
  async create(actorId:string,input:RateInput){const v=this.parse(input);try{const r=await this.database.query<RateRow>(`INSERT INTO consultation_coin_rates(service_id,pandit_profile_id,consultation_mode,billing_unit,coins_per_unit,minimum_start_balance_coins,is_active,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8) RETURNING id,service_id,pandit_profile_id,consultation_mode,billing_unit,coins_per_unit,minimum_start_balance_coins,warning_before_end_seconds,is_active,created_at,updated_at`,[v.service_id,v.pandit_profile_id,v.consultation_mode,v.billing_unit,v.coins_per_unit,v.minimum_start_balance_coins,v.is_active,actorId]);await this.audit(actorId,r.rows[0].id,"consultation_coin_rate.created",v);return this.shape(r.rows[0]);}catch(e){if((e as {code?:string}).code==="23503")throw new BadRequestException("Selected service or Pandit profile does not exist.");if((e as {code?:string}).code==="23505")throw new ConflictException("A rate already exists for this service, Pandit and consultation mode. Edit the existing rate instead.");throw e;}}
  async update(actorId:string,id:string,input:RateInput){if(!/^[0-9a-f-]{36}$/i.test(id))throw new BadRequestException("Invalid rate ID.");const v=this.parse(input,true);if(!Object.keys(v).length)throw new BadRequestException("Provide at least one field to update.");const cols=Object.keys(v),params=cols.map(k=>v[k]);params.push(actorId,id);try{const r=await this.database.query<RateRow>(`UPDATE consultation_coin_rates SET ${cols.map((k,i)=>`${k}=$${i+1}`).join(",")},updated_by=$${params.length-1},updated_at=now() WHERE id=$${params.length} RETURNING id,service_id,pandit_profile_id,consultation_mode,billing_unit,coins_per_unit,minimum_start_balance_coins,warning_before_end_seconds,is_active,created_at,updated_at`,params);if(!r.rows[0])throw new NotFoundException("Consultation coin rate not found.");await this.audit(actorId,id,"consultation_coin_rate.updated",v);return this.shape(r.rows[0]);}catch(e){if((e as {code?:string}).code==="23503")throw new BadRequestException("Selected service or Pandit profile does not exist.");if((e as {code?:string}).code==="23505")throw new ConflictException("A rate already exists for this service, Pandit and consultation mode. Edit the existing rate instead.");throw e;}}
  private async audit(actor:string,id:string,action:string,metadata:Record<string,unknown>){await this.database.query(`INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,'consultation_coin_rate',$3,$4)`,[actor,action,id,JSON.stringify(metadata)]);}
}
