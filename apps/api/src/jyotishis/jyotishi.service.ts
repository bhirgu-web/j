import { BadRequestException,ForbiddenException,Injectable,NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
type Input={publicName?:unknown;legalName?:unknown;phoneE164?:unknown;email?:unknown;bio?:unknown;experienceYears?:unknown;qualifications?:unknown;astrologySystems?:unknown;languages?:unknown;address?:unknown};
const s=(v:unknown,n:number)=>typeof v==="string"?v.trim().slice(0,n):"";
const arr=(v:unknown,n:number,m:number)=>Array.isArray(v)?v.slice(0,n).map(x=>s(x,m)).filter(Boolean):[];
@Injectable()
export class JyotishiService{
 constructor(private readonly db:DatabaseService){}
 private validate(i:Input){
  const publicName=s(i.publicName,120),legalName=s(i.legalName,120),phoneE164=s(i.phoneE164,20),email=s(i.email,254),bio=s(i.bio,3000),experienceYears=Number(i.experienceYears??0);
  if(publicName.length<2||legalName.length<2)throw new BadRequestException("Public and legal names are required.");
  if(!/^\+[1-9]\d{7,14}$/.test(phoneE164))throw new BadRequestException("Enter a valid E.164 mobile number.");
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new BadRequestException("Enter a valid email.");
  if(!Number.isInteger(experienceYears)||experienceYears<0||experienceYears>80)throw new BadRequestException("Experience must be between 0 and 80 years.");
  for(const [v,max,label] of [[i.qualifications,20,"qualifications"],[i.astrologySystems,20,"astrology systems"],[i.languages,10,"languages"]] as const)if(Array.isArray(v)&&v.length>max)throw new BadRequestException("Too many "+label+".");
  const a=i.address&&typeof i.address==="object"&&!Array.isArray(i.address)?i.address as Record<string,unknown>:{};
  const address={country:s(a.country,80)||"India",state:s(a.state,100),district:s(a.district,100),city:s(a.city,100),pinCode:s(a.pinCode,6)};
  if(address.pinCode&&!/^\d{6}$/.test(address.pinCode))throw new BadRequestException("PIN code must contain six digits.");
  const languages=arr(i.languages,10,40);
  return {publicName,legalName,phoneE164,email:email||null,bio:bio||null,experienceYears,qualifications:arr(i.qualifications,20,200),astrologySystems:arr(i.astrologySystems,20,80),languages:languages.length?languages:["hi"],address};
 }
 async getMine(userId:string){const r=await this.db.query("SELECT * FROM jyotishi_profiles WHERE user_id=$1",[userId]);return r.rows[0]??null;}
 async submitApplication(userId:string,input:Input){
  const v=this.validate(input),c=await this.db.getPool().connect();
  try{
   await c.query("BEGIN");
   const u=await c.query("SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.id=$1 AND u.status='active' AND r.code='jyotishi' AND (SELECT count(*) FROM user_roles x WHERE x.user_id=u.id)=1 FOR UPDATE OF u",[userId]);
   if(!u.rows[0])throw new ForbiddenException("An active Jyotishi account is required.");
   const old=await c.query("SELECT id,verification_status FROM jyotishi_profiles WHERE user_id=$1 FOR UPDATE",[userId]);
   if(old.rows[0]&&!["applied","rejected"].includes(old.rows[0].verification_status))throw new ForbiddenException("Application is already under review or approved.");
   let id=old.rows[0]?.id;
   if(id)await c.query("UPDATE jyotishi_profiles SET public_name=$1,legal_name=$2,phone_e164=$3,email=$4,bio=$5,experience_years=$6,qualifications=$7::jsonb,astrology_systems=$8,languages=$9,address=$10::jsonb,verification_status='applied',application_submitted_at=now(),rejection_reason=NULL,updated_at=now() WHERE id=$11",[v.publicName,v.legalName,v.phoneE164,v.email,v.bio,v.experienceYears,JSON.stringify(v.qualifications),v.astrologySystems,v.languages,JSON.stringify(v.address),id]);
   else {const n=await c.query("INSERT INTO jyotishi_profiles(user_id,public_name,legal_name,phone_e164,email,bio,experience_years,qualifications,astrology_systems,languages,address,verification_status,application_submitted_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb,'applied',now()) RETURNING id",[userId,v.publicName,v.legalName,v.phoneE164,v.email,v.bio,v.experienceYears,JSON.stringify(v.qualifications),v.astrologySystems,v.languages,JSON.stringify(v.address)]);id=n.rows[0].id;}
   await c.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'jyotishi.application_submitted','jyotishi_profile',$2,$3)",[userId,id,JSON.stringify({resubmission:Boolean(old.rows[0])})]);
   await c.query("COMMIT");return {success:true,profileId:id,verificationStatus:"applied"};
  }catch(e){await c.query("ROLLBACK");if((e as {code?:string}).code==="23505")throw new BadRequestException("Mobile number is already associated with another Jyotishi.");throw e;}finally{c.release();}
 }
 async listApplications(input:unknown){const status=typeof input==="string"?input:"",valid=["applied","under_review","verified","active","suspended","rejected"];if(status&&!valid.includes(status))throw new BadRequestException("Invalid status.");const r=await this.db.query("SELECT p.id,p.user_id,p.public_name,p.legal_name,p.phone_e164,p.email,p.experience_years,p.verification_status,p.application_submitted_at,p.created_at,u.display_name AS account_name,u.status AS account_status FROM jyotishi_profiles p JOIN users u ON u.id=p.user_id "+(status?"WHERE p.verification_status=$1 ":"")+"ORDER BY p.application_submitted_at DESC NULLS LAST,p.created_at DESC LIMIT 200",status?[status]:[]);return {items:r.rows};}
 async getApplication(id:string){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))throw new BadRequestException("Invalid profile ID.");const r=await this.db.query("SELECT p.*,u.display_name AS account_name,u.status AS account_status FROM jyotishi_profiles p JOIN users u ON u.id=p.user_id WHERE p.id=$1",[id]);if(!r.rows[0])throw new NotFoundException("Jyotishi profile not found.");return r.rows[0];}
 async transition(actor:string,id:string,input:{status?:unknown;reason?:unknown}){
  const status=input.status,reason=s(input.reason,1000);if(typeof status!=="string"||!["under_review","verified","active","suspended","rejected"].includes(status))throw new BadRequestException("Invalid status.");if(status==="rejected"&&!reason)throw new BadRequestException("A rejection reason is required.");
  const c=await this.db.getPool().connect();try{await c.query("BEGIN");const r=await c.query("SELECT id,verification_status FROM jyotishi_profiles WHERE id=$1 FOR UPDATE",[id]);if(!r.rows[0])throw new NotFoundException("Jyotishi profile not found.");const from=r.rows[0].verification_status;const map:Record<string,string[]>={applied:["under_review","rejected"],under_review:["verified","rejected"],verified:["active","suspended"],active:["suspended"],suspended:["active"],rejected:[]};if(!map[from]?.includes(status))throw new BadRequestException("Invalid verification state transition.");await c.query("UPDATE jyotishi_profiles SET verification_status=$1,rejection_reason=$2,verified_at=CASE WHEN $1 IN ('verified','active') THEN now() ELSE verified_at END,verified_by=CASE WHEN $1 IN ('verified','active') THEN $3 ELSE verified_by END,updated_at=now() WHERE id=$4",[status,status==="rejected"?reason:null,actor,id]);await c.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'admin.jyotishi_verification_changed','jyotishi_profile',$2,$3)",[actor,id,JSON.stringify({from,to:status,reason:reason||null})]);await c.query("COMMIT");return {success:true,profileId:id,verificationStatus:status};}catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }
}