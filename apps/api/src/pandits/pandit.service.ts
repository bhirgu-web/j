import { BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { parseStrictIsoDateTime } from "../strict-iso-date-time";

type ApplicationInput={publicName?:unknown;legalName?:unknown;phoneE164?:unknown;email?:unknown;bio?:unknown;experienceYears?:unknown;qualifications?:unknown;sampradaya?:unknown;languages?:unknown;address?:unknown;serviceAreas?:unknown};
const textValue=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
@Injectable()
export class PanditService {
 constructor(private readonly db:DatabaseService){}
 private validate(input:ApplicationInput){
  const publicName=textValue(input.publicName,120),legalName=textValue(input.legalName,120),phoneE164=textValue(input.phoneE164,20),email=textValue(input.email,254),bio=textValue(input.bio,3000);
  const experienceYears=Number(input.experienceYears??0);
  if(publicName.length<2||legalName.length<2)throw new BadRequestException("Public name and legal name are required.");
  if(!/^\+[1-9]\d{7,14}$/.test(phoneE164))throw new BadRequestException("Enter a valid phone number in international E.164 format.");
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new BadRequestException("Enter a valid email address.");
  if(!Number.isInteger(experienceYears)||experienceYears<0||experienceYears>80)throw new BadRequestException("Experience must be between 0 and 80 years.");
  const qualifications=Array.isArray(input.qualifications)?input.qualifications.filter((x):x is string=>typeof x==="string").map(x=>x.trim()).filter(Boolean).slice(0,20).map(x=>x.slice(0,200)):[];
  const languages=Array.isArray(input.languages)?input.languages.filter((x):x is string=>typeof x==="string").map(x=>x.trim().slice(0,40)).filter(Boolean).slice(0,10):["hi"];
  const rawAddress=input.address&&typeof input.address==="object"&&!Array.isArray(input.address)?input.address as Record<string,unknown>:{};
  const address={state:textValue(rawAddress.state,100),district:textValue(rawAddress.district,100),city:textValue(rawAddress.city,100),pinCode:textValue(rawAddress.pinCode,6)};
  if(address.pinCode&&!/^[0-9]{6}$/.test(address.pinCode))throw new BadRequestException("Address PIN code must contain six digits.");
  if(Array.isArray(input.qualifications)&&input.qualifications.length>20)throw new BadRequestException("You can enter up to 20 qualifications.");
  if(Array.isArray(input.languages)&&input.languages.length>10)throw new BadRequestException("You can enter up to 10 languages.");
  if(Array.isArray(input.serviceAreas)&&input.serviceAreas.length>50)throw new BadRequestException("You can enter up to 50 service areas.");
  const serviceAreas=Array.isArray(input.serviceAreas)?input.serviceAreas.slice(0,50).map((area)=>{
   if(!area||typeof area!=="object"||Array.isArray(area))throw new BadRequestException("Invalid service area.");
   const a=area as Record<string,unknown>,pinCode=textValue(a.pinCode,6);
   if(pinCode&&!/^\d{6}$/.test(pinCode))throw new BadRequestException("PIN code must contain six digits.");
   return {stateCode:textValue(a.stateCode,20),district:textValue(a.district,100),city:textValue(a.city,100),pinCode,offersOffline:a.offersOffline===true};
  }):[];
  return {publicName,legalName,phoneE164,email:email||null,bio:bio||null,experienceYears,qualifications,sampradaya:textValue(input.sampradaya,120)||null,languages,address,serviceAreas};
 }
 async getMyApplication(userId:string){
  const result=await this.db.query("SELECT p.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('stateCode',sa.state_code,'district',sa.district,'city',sa.city,'pinCode',sa.pin_code,'offersOffline',sa.offers_offline)) FROM service_areas sa WHERE sa.pandit_profile_id=p.id),'[]'::jsonb) AS service_areas FROM pandit_profiles p WHERE p.user_id=$1",[userId]);
  return result.rows[0]??null;
 }
 async submitApplication(userId:string,input:ApplicationInput){
  const v=this.validate(input),client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const owner=await client.query<{phone_e164:string;phone_verified_at:Date|null}>("SELECT phone_e164,phone_verified_at FROM users WHERE id=$1 AND status='active' FOR UPDATE",[userId]);
   if(!owner.rows[0]?.phone_verified_at||owner.rows[0].phone_e164!==v.phoneE164)throw new ForbiddenException("Application mobile number must match the verified Pandit account number.");
   const prior=await client.query<{id:string;verification_status:string}>("SELECT id,verification_status FROM pandit_profiles WHERE user_id=$1 FOR UPDATE",[userId]);
   if(prior.rowCount&& !["applied","rejected"].includes(prior.rows[0].verification_status))throw new ForbiddenException("Your application is already under review or approved. Contact support to update it.");
   let profileId:string;
   if(prior.rowCount){
    profileId=prior.rows[0].id;
    if(prior.rows[0].verification_status==="rejected"){
     await client.query("UPDATE pandit_verification_documents SET review_status='rejected',reviewed_by=$1,reviewed_at=now(),review_note='Superseded by a resubmitted Pandit application; upload fresh documents for review.' WHERE pandit_profile_id=$2 AND review_status<>'rejected'",[userId,profileId]);
     await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.documents_invalidated_on_resubmission','pandit_profile',$2,$3)",[userId,profileId,JSON.stringify({reason:"rejected_application_resubmitted"})]);
    }
    await client.query(`UPDATE pandit_profiles SET public_name=$1,legal_name=$2,phone_e164=$3,email=$4,bio=$5,experience_years=$6,qualifications=$7::jsonb,sampradaya=$8,languages=$9,address=$10::jsonb,verification_status='applied',application_submitted_at=now(),rejection_reason=NULL,updated_at=now() WHERE id=$11`,
     [v.publicName,v.legalName,v.phoneE164,v.email,v.bio,v.experienceYears,JSON.stringify(v.qualifications),v.sampradaya,v.languages,JSON.stringify(v.address),profileId]);
    await client.query("DELETE FROM service_areas WHERE pandit_profile_id=$1",[profileId]);
   }else{
    const created=await client.query<{id:string}>(`INSERT INTO pandit_profiles(user_id,public_name,legal_name,phone_e164,email,bio,experience_years,qualifications,sampradaya,languages,address,verification_status,application_submitted_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb,'applied',now()) RETURNING id`,
     [userId,v.publicName,v.legalName,v.phoneE164,v.email,v.bio,v.experienceYears,JSON.stringify(v.qualifications),v.sampradaya,v.languages,JSON.stringify(v.address)]);
    profileId=created.rows[0].id;
   }
   for(const area of v.serviceAreas)await client.query("INSERT INTO service_areas(pandit_profile_id,state_code,district,city,pin_code,offers_offline) VALUES($1,$2,$3,$4,$5,$6)",[profileId,area.stateCode||null,area.district||null,area.city||null,area.pinCode||null,area.offersOffline]);
   await client.query("INSERT INTO pandit_verification_events(pandit_profile_id,actor_user_id,from_status,to_status,reason) VALUES($1,$2,$3,'applied','Application submitted by Pandit')",[profileId,userId,prior.rows[0]?.verification_status??null]);
   await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id) VALUES($1,'pandit.application_submitted','pandit_profile',$2)",[userId,profileId]);
   await client.query("COMMIT");
   return {success:true,profileId,verificationStatus:"applied",message:"आवेदन प्राप्त हुआ। दस्तावेज़ों की जाँच और Admin समीक्षा के बाद ही प्रोफ़ाइल सक्रिय होगी।"};
  }catch(error){await client.query("ROLLBACK");if((error as {code?:string}).code==="23505")throw new BadRequestException("This mobile number is already associated with another Pandit profile.");throw error;}finally{client.release();}
 }
 async listApplications(statusInput:unknown){
  const status=typeof statusInput==="string"?statusInput:"";
  const allowed=["applied","under_review","verified","active","suspended","rejected"];
  if(status&&!allowed.includes(status))throw new BadRequestException("Invalid verification status.");
  const result=await this.db.query(`SELECT p.id,p.public_name,p.legal_name,p.phone_e164,p.email,p.experience_years,p.verification_status,p.application_submitted_at,p.created_at,u.display_name AS account_name,COALESCE((SELECT count(*)::int FROM pandit_verification_documents d WHERE d.pandit_profile_id=p.id),0) AS document_count FROM pandit_profiles p JOIN users u ON u.id=p.user_id ${status?"WHERE p.verification_status=$1":""} ORDER BY p.application_submitted_at DESC NULLS LAST,p.created_at DESC LIMIT 200`,status?[status]:[]);
  return {items:result.rows};
 }
 async getApplication(profileId:string){
  const result=await this.db.query("SELECT p.*,u.display_name AS account_name,u.status AS account_status,COALESCE((SELECT jsonb_agg(jsonb_build_object('stateCode',sa.state_code,'district',sa.district,'city',sa.city,'pinCode',sa.pin_code,'offersOffline',sa.offers_offline)) FROM service_areas sa WHERE sa.pandit_profile_id=p.id),'[]'::jsonb) AS service_areas,COALESCE((SELECT jsonb_agg(jsonb_build_object('id',d.id,'documentType',d.document_type,'filename',d.original_filename,'mimeType',d.mime_type,'sizeBytes',d.size_bytes,'reviewStatus',d.review_status,'scanStatus',d.scan_status,'reviewNote',d.review_note,'uploadedAt',d.uploaded_at)) FROM pandit_verification_documents d WHERE d.pandit_profile_id=p.id),'[]'::jsonb) AS documents FROM pandit_profiles p JOIN users u ON u.id=p.user_id WHERE p.id=$1",[profileId]);
  if(!result.rowCount)throw new NotFoundException("Pandit application not found.");
  const history=await this.db.query(
   `SELECT 'status' AS event_type,e.id,e.from_status,e.to_status,e.reason,
      u.display_name AS actor_name,e.created_at,NULL::text AS document_type,NULL::text AS action
    FROM pandit_verification_events e
    LEFT JOIN users u ON u.id=e.actor_user_id
    WHERE e.pandit_profile_id=$1
    UNION ALL
    SELECT 'document' AS event_type,a.id,NULL::text AS from_status,NULL::text AS to_status,
      a.metadata->>'reason' AS reason,u.display_name AS actor_name,a.created_at,
      a.metadata->>'documentType' AS document_type,a.action
    FROM audit_logs a
    LEFT JOIN users u ON u.id=a.actor_user_id
    WHERE a.entity_type='pandit_verification_document'
      AND a.entity_id IN (SELECT d.id::text FROM pandit_verification_documents d WHERE d.pandit_profile_id=$1)
    ORDER BY created_at DESC
    LIMIT 100`
   ,[profileId]);
  return {...result.rows[0],history:history.rows};
 }
 async transition(actorId:string,profileId:string,input:{status?:unknown;reason?:unknown}){
  const next=typeof input.status==="string"?input.status:"",reason=textValue(input.reason,1000);
  const graph:Record<string,string[]>={applied:["under_review"],under_review:["verified","rejected"],verified:["active","suspended"],active:["suspended"],suspended:["active"],rejected:["under_review"]};
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const owner=await client.query<{user_id:string}>("SELECT user_id FROM pandit_profiles WHERE id=$1",[profileId]);
   if(!owner.rows[0])throw new NotFoundException("Pandit application not found.");
   // Match the user -> profile lock order used by OTP session issuance.
   await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE",[owner.rows[0].user_id]);
   const found=await client.query<{id:string;verification_status:string;user_id:string}>("SELECT id,verification_status,user_id FROM pandit_profiles WHERE id=$1 FOR UPDATE",[profileId]);
   const p=found.rows[0];if(!p)throw new NotFoundException("Pandit application not found.");
   if(!(graph[p.verification_status]??[]).includes(next))throw new BadRequestException(`Transition from ${p.verification_status} to ${next} is not allowed.`);
   if(next==="verified"||next==="active"){
    const docs=await client.query<{document_type:string}>( "SELECT document_type FROM pandit_verification_documents WHERE pandit_profile_id=$1 AND review_status='approved' AND upload_status='finalized' AND scan_status='clean'",[profileId]);
    const types=new Set(docs.rows.map(x=>x.document_type));
    if(!types.has("qualification"))throw new BadRequestException("At least one approved qualification document is required before verification or activation. Identity documents are not required for Phase 1 email-based onboarding.");
   }
   if(next==="rejected"&&!reason)throw new BadRequestException("A rejection reason is required.");
   await client.query("UPDATE pandit_profiles SET verification_status=$1,verified_at=CASE WHEN $1='verified' THEN now() ELSE verified_at END,verified_by=CASE WHEN $1='verified' THEN $2 ELSE verified_by END,rejection_reason=CASE WHEN $1='rejected' THEN $3 ELSE NULL END,updated_at=now() WHERE id=$4",[next,actorId,reason||null,profileId]);
   if(next==="suspended"){
    await client.query("UPDATE pandit_availability_rules SET is_active=false WHERE pandit_profile_id=$1",[profileId]);
    await client.query("DELETE FROM auth_sessions WHERE user_id=$1",[p.user_id]);
   }
   await client.query("INSERT INTO pandit_verification_events(pandit_profile_id,actor_user_id,from_status,to_status,reason) VALUES($1,$2,$3,$4,$5)",[profileId,actorId,p.verification_status,next,reason||null]);
   await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.verification_status_changed','pandit_profile',$2,$3)",[actorId,profileId,JSON.stringify({from:p.verification_status,to:next,reason})]);
   await client.query("COMMIT");
   return {success:true,profileId,verificationStatus:next};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }
 async reviewDocument(actorId:string,profileId:string,documentId:string,input:{status?:unknown;reason?:unknown}){
  const status=typeof input.status==="string"?input.status:"";
  const reason=textValue(input.reason,1000);
  if(!["approved","rejected"].includes(status))throw new BadRequestException("Document review status must be approved or rejected.");
  if(status==="rejected"&&!reason)throw new BadRequestException("A rejection reason is required.");
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const found=await client.query<{id:string;document_type:string;review_status:string;scan_status:string;upload_status:string}>(
    "SELECT id,document_type,review_status,scan_status,upload_status FROM pandit_verification_documents WHERE id=$1 AND pandit_profile_id=$2 FOR UPDATE",
    [documentId,profileId]);
   const document=found.rows[0];
   if(!document)throw new NotFoundException("Verification document not found for this application.");
   if(document.review_status!=="pending")throw new BadRequestException("Only pending documents can be reviewed.");
   if(status==="approved"&&(document.upload_status!=="finalized"||document.scan_status!=="clean"))throw new BadRequestException("A document cannot be approved unless it is finalized and has a clean malware scan.");
   if(status==="rejected"&&(document.upload_status!=="finalized"||(document.scan_status!=="clean"&&document.scan_status!=="infected"&&document.scan_status!=="scan_failed")))throw new BadRequestException("A document can only be rejected after finalization and a recorded scan outcome.");
   await client.query("UPDATE pandit_verification_documents SET review_status=$1,reviewed_by=$2,reviewed_at=now(),review_note=$3 WHERE id=$4",
    [status,actorId,reason||null,documentId]);
   await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,'pandit_verification_document',$3,$4)",
    [actorId,"pandit.document_"+status,documentId,JSON.stringify({profileId,documentType:document.document_type,reason:reason||null})]);
   await client.query("COMMIT");
   return {success:true,documentId,reviewStatus:status};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }

 async getMyAvailability(userId:string){
  const profile=await this.db.query<{id:string}>("SELECT id FROM pandit_profiles WHERE user_id=$1",[userId]);
  if(!profile.rowCount)throw new NotFoundException("Submit your Pandit application before setting availability.");
  const result=await this.db.query("SELECT id,weekday,start_time::text,end_time::text,timezone,is_active FROM pandit_availability_rules WHERE pandit_profile_id=$1 ORDER BY weekday,start_time",[profile.rows[0].id]);
  return {items:result.rows};
 }
 async replaceMyAvailability(userId:string,input:unknown,timezoneInput:unknown){
  const timezone=typeof timezoneInput==="string"?timezoneInput.trim():"";
  try{if(!timezone||timezone.length>80)throw new Error("invalid");new Intl.DateTimeFormat("en-US",{timeZone:timezone}).format(new Date());}
  catch{throw new BadRequestException("Provide a valid IANA timezone, for example Asia/Kolkata.");}
  if(!Array.isArray(input)||input.length>42)throw new BadRequestException("Provide at most 42 weekly availability slots.");
  const slots=input.map((value)=>{
   if(!value||typeof value!=="object"||Array.isArray(value))throw new BadRequestException("Invalid availability slot.");
   const slot=value as Record<string,unknown>,weekday=Number(slot.weekday),start=typeof slot.startTime==="string"?slot.startTime:"",end=typeof slot.endTime==="string"?slot.endTime:"";
   if(!Number.isInteger(weekday)||weekday<0||weekday>6)throw new BadRequestException("Weekday must be between 0 (Sunday) and 6 (Saturday).");
   if(!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(start)||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(end)||start>=end)throw new BadRequestException("Each availability slot needs valid 24-hour times with end after start.");
   return {weekday,start,end};
  });
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
   const a=slots[i],b=slots[j];
   if(a.weekday===b.weekday&&a.start<b.end&&b.start<a.end)throw new BadRequestException("Availability slots on the same weekday cannot overlap.");
  }
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   // Lock the owning profile inside the same transaction so concurrent saves cannot
   // interleave their delete/insert operations and leave a mixed availability set.
   const profile=await client.query<{id:string;verification_status:string}>("SELECT id,verification_status FROM pandit_profiles WHERE user_id=$1 FOR UPDATE",[userId]);
   if(!profile.rowCount)throw new NotFoundException("Submit your Pandit application before setting availability.");
   if(profile.rows[0].verification_status!=="active")throw new ForbiddenException("Availability can be published only after Admin activates your Pandit profile.");
   const profileId=profile.rows[0].id;
   await client.query("DELETE FROM pandit_availability_rules WHERE pandit_profile_id=$1",[profileId]);
   for(const slot of slots)await client.query("INSERT INTO pandit_availability_rules(pandit_profile_id,weekday,start_time,end_time,timezone,is_active) VALUES($1,$2,$3::time,$4::time,$5,true)",[profileId,slot.weekday,slot.start,slot.end,timezone]);
   await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.availability_updated','pandit_profile',$2,$3)",[userId,profileId,JSON.stringify({slotCount:slots.length,timezone})]);
   await client.query("COMMIT");
   return {success:true,slotCount:slots.length,timezone};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }

 async listExternalDocumentRequests(profileId:string){
  const profile=await this.db.query("SELECT id FROM pandit_profiles WHERE id=$1",[profileId]);
  if(!profile.rowCount)throw new NotFoundException("Pandit application not found.");
  const result=await this.db.query(
   "SELECT id,document_label,request_note,status,requested_at,received_at,reviewed_at,review_note FROM pandit_external_document_requests WHERE pandit_profile_id=$1 ORDER BY requested_at DESC LIMIT 100",
   [profileId]);
  return {items:result.rows};
 }
 async createExternalDocumentRequest(actorId:string,profileId:string,input:{documentLabel?:unknown;requestNote?:unknown}){
  const label=textValue(input.documentLabel,120),note=textValue(input.requestNote,500);
  if(label.length<2)throw new BadRequestException("Document name/description is required.");
  if(/aadhaar|aadhar|pan\b|bank|account number|ifsc|password|otp|passport|driving licence|driving license|voter.?id|आधार|पैन|बैंक|पासपोर्ट/i.test(label+" "+note)){
   throw new BadRequestException("Highly sensitive identity or financial information must not be requested through ordinary email. Use an approved secure collection process or avoid collecting it.");
  }
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const result=await client.query(
    "INSERT INTO pandit_external_document_requests(pandit_profile_id,document_label,request_note,requested_by) SELECT id,$2,$3,$4 FROM pandit_profiles WHERE id=$1 RETURNING id,document_label,request_note,status,requested_at,received_at,reviewed_at,review_note",
    [profileId,label,note||null,actorId]);
   if(!result.rowCount)throw new NotFoundException("Pandit application not found.");
   await client.query(
    "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.external_document_requested','pandit_profile',$2,$3)",
    [actorId,profileId,JSON.stringify({requestId:result.rows[0].id,label,status:"email_requested"})]);
   await client.query("COMMIT");
   return {success:true,item:result.rows[0]};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }
 async updateExternalDocumentRequest(actorId:string,profileId:string,requestId:string,input:{status?:unknown;reviewNote?:unknown}){
  const status=typeof input.status==="string"?input.status:"",note=textValue(input.reviewNote,1000);
  const allowed=["email_requested","received","under_review","approved","rejected"];
  if(!allowed.includes(status))throw new BadRequestException("Invalid external document request status.");
  if(status==="rejected"&&!note)throw new BadRequestException("A reason is required when rejecting a received document.");
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const found=await client.query<{id:string;status:string;document_label:string}>(
    "SELECT id,status,document_label FROM pandit_external_document_requests WHERE id=$1 AND pandit_profile_id=$2 FOR UPDATE",
    [requestId,profileId]);
   const item=found.rows[0];
   if(!item)throw new NotFoundException("External document request not found.");
   const transitions:Record<string,string[]>={email_requested:["received"],received:["under_review"],under_review:["approved","rejected"],rejected:["email_requested"],approved:[]};
   if(status!==item.status&&!(transitions[item.status]??[]).includes(status))throw new BadRequestException("This external document request status transition is not allowed.");
   await client.query(
    "UPDATE pandit_external_document_requests SET status=$1,received_at=CASE WHEN $1='received' THEN COALESCE(received_at,now()) ELSE received_at END,reviewed_by=CASE WHEN $1 IN ('approved','rejected') THEN $2 ELSE reviewed_by END,reviewed_at=CASE WHEN $1 IN ('approved','rejected') THEN now() ELSE reviewed_at END,review_note=CASE WHEN $1 IN ('approved','rejected') THEN $3 ELSE review_note END,updated_at=now() WHERE id=$4",
    [status,actorId,note||null,requestId]);
   await client.query(
    "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'pandit.external_document_status_changed','pandit_profile',$2,$3)",
    [actorId,profileId,JSON.stringify({requestId,label:item.document_label,from:item.status,to:status,reviewNote:note||null})]);
   await client.query("COMMIT");
   return {success:true,requestId,status};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }

async listAdminConsultationBookings(actorId:string,profileId:string){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(profileId))throw new BadRequestException("Invalid Pandit profile ID.");
  const profile=await this.db.query<{id:string}>("SELECT id FROM pandit_profiles WHERE id=$1",[profileId]);
  if(!profile.rowCount)throw new NotFoundException("Pandit profile not found.");
  const result=await this.db.query(
   `SELECT b.id,b.booking_number,b.status,b.service_id,s.name AS service_name,
     b.customer_id,u.display_name AS customer_name,b.consultation_mode,
     b.currency,b.scheduled_at,b.customer_timezone,b.created_at
    FROM bookings b JOIN services s ON s.id=b.service_id
    JOIN users u ON u.id=b.customer_id
    WHERE b.pandit_profile_id=$1 AND b.consultation_mode IS NOT NULL
    ORDER BY b.created_at DESC LIMIT 200`,[profileId]);
  await this.db.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'admin.pandit_consultation_bookings_viewed','pandit_profile',$2,'{}'::jsonb)",[actorId,profileId]);
  return {items:result.rows};
 }
 async getAdminAvailability(actorId:string,profileId:string){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(profileId))throw new BadRequestException("Invalid Pandit profile ID.");
  const profile=await this.db.query<{id:string}>("SELECT id FROM pandit_profiles WHERE id=$1",[profileId]);
  if(!profile.rowCount)throw new NotFoundException("Pandit profile not found.");
  const result=await this.db.query("SELECT id,weekday,start_time::text,end_time::text,timezone,is_active FROM pandit_availability_rules WHERE pandit_profile_id=$1 ORDER BY weekday,start_time",[profileId]);
  await this.db.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'admin.pandit_availability_viewed','pandit_profile',$2,'{}'::jsonb)",[actorId,profileId]);
  return {items:result.rows};
 }

async listMyConsultationBookings(userId:string){
  const result=await this.db.query(
   `SELECT b.id,b.booking_number,b.status,b.service_id,s.name AS service_name,
     b.customer_id,u.display_name AS customer_name,b.consultation_mode,
     b.inr_rate_id,b.inr_rate_snapshot,b.currency,b.scheduled_at,
     b.customer_timezone,b.customer_notes,b.created_at
    FROM bookings b
    JOIN pandit_profiles p ON p.id=b.pandit_profile_id
    JOIN services s ON s.id=b.service_id
    JOIN users u ON u.id=b.customer_id
    WHERE p.user_id=$1 AND b.consultation_mode IS NOT NULL
    ORDER BY CASE b.status WHEN 'requested' THEN 0 WHEN 'accepted' THEN 1 WHEN 'scheduled' THEN 2 ELSE 3 END,b.scheduled_at NULLS FIRST,b.created_at DESC
    LIMIT 200`,[userId]);
  return {items:result.rows};
 }
 async respondToConsultationBooking(userId:string,bookingId:string,input:{decision?:unknown;reason?:unknown}){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))throw new BadRequestException("Invalid booking ID.");
  const decision=typeof input.decision==="string"?input.decision:"";
  const reason=textValue(input.reason,500);
  if(!["accept","decline"].includes(decision))throw new BadRequestException("Choose accept or decline.");
  if(decision==="decline"&&!reason)throw new BadRequestException("A short reason is required when declining a booking.");
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const found=await client.query<{id:string;status:string;booking_number:string;customer_id:string;pandit_profile_id:string;verification_status:string;scheduled_at:Date|null;slot_duration_minutes:number|null}>(
    `SELECT b.id,b.status,b.booking_number,b.customer_id,b.pandit_profile_id,p.verification_status,b.scheduled_at,b.slot_duration_minutes
     FROM bookings b JOIN pandit_profiles p ON p.id=b.pandit_profile_id
     WHERE b.id=$1 AND b.provider_type='pandit' AND b.jyotishi_profile_id IS NULL AND p.user_id=$2
     FOR UPDATE OF b,p`,[bookingId,userId]);
   const booking=found.rows[0];
   if(!booking)throw new NotFoundException("Consultation booking not found.");
   if(booking.verification_status!=="active")throw new ForbiddenException("Only an active Pandit can respond to consultation bookings.");
   if(booking.status!=="requested")throw new BadRequestException("Only requested bookings can be accepted or declined.");
   let providerTimezone:string|null=null;
   if(decision==="accept"&&booking.scheduled_at){
    if(new Date(booking.scheduled_at).getTime()<=Date.now())
      throw new ConflictException("The scheduled consultation time has passed. Ask the customer to request a new time.");
    if(!Number.isSafeInteger(booking.slot_duration_minutes)||!booking.slot_duration_minutes||booking.slot_duration_minutes<1||booking.slot_duration_minutes>1440)
      throw new ConflictException("This scheduled booking has no valid duration snapshot. Admin must resolve it before acceptance.");
    const tz=await client.query<{timezone:string}>("SELECT DISTINCT timezone FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true",[booking.pandit_profile_id]);
    if(tz.rows.length!==1||!tz.rows[0].timezone)throw new ConflictException("Pandit must publish availability in exactly one timezone before accepting a scheduled booking.");
    providerTimezone=tz.rows[0].timezone;
    try{new Intl.DateTimeFormat("en-US",{timeZone:providerTimezone}).format(new Date());}catch{throw new ConflictException("Pandit's configured availability timezone is invalid.");}
    const available=await client.query(
     `SELECT 1 FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true AND timezone=$4
      AND weekday=EXTRACT(DOW FROM $2::timestamptz AT TIME ZONE $4)::int
      AND $2::timestamptz >= ((($2::timestamptz AT TIME ZONE $4)::date + start_time) AT TIME ZONE $4)
      AND $2::timestamptz + ($3::int * interval '1 minute') <= ((($2::timestamptz AT TIME ZONE $4)::date + end_time) AT TIME ZONE $4)
      LIMIT 1`,
     [booking.pandit_profile_id,booking.scheduled_at,booking.slot_duration_minutes,providerTimezone]);
    if(!available.rowCount)throw new ConflictException("The complete consultation duration does not fit inside the Pandit's current availability.");
    const conflict=await client.query(
     `SELECT id FROM bookings WHERE provider_type='pandit' AND pandit_profile_id=$1
      AND scheduled_at IS NOT NULL AND status IN ('accepted','scheduled','in_progress') AND id<>$2
      AND (slot_duration_minutes IS NULL OR
       (scheduled_at < $3::timestamptz + ($4::int * interval '1 minute')
        AND scheduled_at + (slot_duration_minutes * interval '1 minute') > $3::timestamptz))
      LIMIT 1`,
     [booking.pandit_profile_id,bookingId,booking.scheduled_at,booking.slot_duration_minutes]);
    if(conflict.rowCount)throw new ConflictException("This booking overlaps another reserved provider slot or an older booking with unknown duration.");
   }
   const next=decision==="accept"?"accepted":"cancelled";
   await client.query("UPDATE bookings SET status=$1,provider_timezone=COALESCE($2,provider_timezone),updated_at=now() WHERE id=$3",[next,providerTimezone,bookingId]);
   await client.query(
    `INSERT INTO consultation_booking_notifications(booking_id,recipient_user_id,event_type,payload)
     VALUES($1,$2,$3,$4::jsonb)
     ON CONFLICT(booking_id,recipient_user_id,event_type) DO NOTHING`,
    [bookingId,booking.customer_id,decision==="accept"?"booking_accepted":"booking_declined",
      JSON.stringify({bookingNumber:booking.booking_number,reason:reason||null,slotDurationMinutes:booking.slot_duration_minutes,providerTimezone})]);
   await client.query(
    "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,'booking',$3,$4)",
    [userId,decision==="accept"?"consultation.booking_accepted":"consultation.booking_declined",bookingId,JSON.stringify({bookingNumber:booking.booking_number,customerId:booking.customer_id,reason:reason||null,slotDurationMinutes:booking.slot_duration_minutes,providerTimezone})]);
   await client.query("COMMIT");
   return {success:true,bookingId,status:next,message:decision==="accept"?"Booking स्वीकार हुई। Consultation अभी शुरू नहीं हुई है।":"Booking decline कर दी गई।"};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }
 async cancelAcceptedConsultationBooking(userId:string,bookingId:string,input:{reason?:unknown}){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))throw new BadRequestException("Invalid booking ID.");
  const reason=textValue(input.reason,500);
  if(reason.length<5)throw new BadRequestException("Please provide a cancellation reason of at least 5 characters.");
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const found=await client.query<{id:string;status:string;booking_number:string;customer_id:string;pandit_profile_id:string;verification_status:string}>(
    `SELECT b.id,b.status,b.booking_number,b.customer_id,b.pandit_profile_id,p.verification_status
     FROM bookings b JOIN pandit_profiles p ON p.id=b.pandit_profile_id
     WHERE b.id=$1 AND b.provider_type='pandit' AND b.jyotishi_profile_id IS NULL AND p.user_id=$2
     FOR UPDATE OF b,p`,[bookingId,userId]);
   const booking=found.rows[0];
   if(!booking)throw new NotFoundException("Consultation booking not found.");
   if(booking.verification_status!=="active")throw new ForbiddenException("Only an active Pandit can cancel an accepted consultation.");
   if(booking.status!=="accepted")throw new BadRequestException("Only accepted consultations can be cancelled here. Requested bookings must be declined; started consultations need the formal interruption/refund workflow.");
   const session=await client.query<{id:string}>(
    "SELECT id FROM consultation_coin_sessions WHERE booking_id=$1 FOR UPDATE",[bookingId]);
   if(session.rowCount)throw new ConflictException("A consultation session has already been created. Use the formal interruption and refund workflow; this cancellation was not applied.");
   await client.query("UPDATE bookings SET status='cancelled',updated_at=now() WHERE id=$1 AND status='accepted'",[bookingId]);
   await client.query(
    `INSERT INTO consultation_booking_notifications(booking_id,recipient_user_id,event_type,payload)
     VALUES($1,$2,'booking_cancelled_by_pandit',$3::jsonb)
     ON CONFLICT(booking_id,recipient_user_id,event_type) DO NOTHING`,
    [bookingId,booking.customer_id,JSON.stringify({bookingNumber:booking.booking_number,reason})]);
   await client.query(
    "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'consultation.booking_cancelled_by_pandit','booking',$2,$3)",
    [userId,bookingId,JSON.stringify({bookingNumber:booking.booking_number,customerId:booking.customer_id,reason,sessionStarted:false})]);
   await client.query("COMMIT");
   return {success:true,bookingId,status:"cancelled",message:"Accepted booking cancelled before session start. No consultation-minute debit was made."};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }

 async respondToRescheduleRequest(userId:string,requestId:string,input:{decision?:unknown;reason?:unknown}){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))throw new BadRequestException("Invalid reschedule request ID.");
  const decision=typeof input.decision==="string"?input.decision:"";
  if(!["accept","decline"].includes(decision))throw new BadRequestException("Choose accept or decline.");
  const reason=textValue(input.reason,500);
  const client=await this.db.getPool().connect();
  try{
   await client.query("BEGIN");
   const found=await client.query<{id:string;booking_id:string;status:string;proposed_scheduled_at:Date;booking_number:string;customer_id:string;pandit_profile_id:string;verification_status:string;slot_duration_minutes:number|null}>(
    `SELECT r.id,r.booking_id,r.status,r.proposed_scheduled_at,b.booking_number,b.customer_id,b.pandit_profile_id,p.verification_status,b.slot_duration_minutes
     FROM consultation_reschedule_requests r JOIN bookings b ON b.id=r.booking_id
     JOIN pandit_profiles p ON p.id=b.pandit_profile_id
     WHERE r.id=$1 AND p.user_id=$2 AND b.provider_type='pandit' FOR UPDATE OF r,b,p`,[requestId,userId]);
   const r=found.rows[0];
   if(!r)throw new NotFoundException("Reschedule request not found.");
   if(r.verification_status!=="active")throw new ForbiddenException("Only an active Pandit can respond to reschedule requests.");
   if(r.status!=="pending")throw new BadRequestException("This reschedule request has already been processed.");
   const session=await client.query("SELECT id FROM consultation_coin_sessions WHERE booking_id=$1 FOR UPDATE",[r.booking_id]);
   if(session.rowCount)throw new ConflictException("The consultation has already started and cannot be rescheduled.");
   if(decision==="accept"){
    if(new Date(r.proposed_scheduled_at).getTime()<=Date.now())throw new ConflictException("The proposed consultation time has passed. Ask the customer to submit a new time.");
    if(!Number.isSafeInteger(r.slot_duration_minutes)||!r.slot_duration_minutes||r.slot_duration_minutes<1||r.slot_duration_minutes>1440)
      throw new ConflictException("This booking has no valid duration snapshot. Admin must resolve it before rescheduling.");
    await client.query("SELECT id FROM pandit_profiles WHERE id=$1 FOR UPDATE",[r.pandit_profile_id]);
    const tz=await client.query<{timezone:string}>(`SELECT DISTINCT timezone FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true`,[r.pandit_profile_id]);
    if(tz.rows.length!==1||!tz.rows[0].timezone)throw new ConflictException("Pandit must publish availability in exactly one valid timezone before rescheduling.");
    const timezone=tz.rows[0].timezone;
    try{new Intl.DateTimeFormat("en-US",{timeZone:timezone}).format(new Date());}catch{throw new ConflictException("Pandit's configured availability timezone is invalid.");}
    const available=await client.query(
     `SELECT 1 FROM pandit_availability_rules WHERE pandit_profile_id=$1 AND is_active=true AND timezone=$4
      AND weekday=EXTRACT(DOW FROM $2::timestamptz AT TIME ZONE $4)::int
      AND $2::timestamptz >= ((($2::timestamptz AT TIME ZONE $4)::date + start_time) AT TIME ZONE $4)
      AND $2::timestamptz + ($3::int * interval '1 minute') <= ((($2::timestamptz AT TIME ZONE $4)::date + end_time) AT TIME ZONE $4) LIMIT 1`,
     [r.pandit_profile_id,r.proposed_scheduled_at,r.slot_duration_minutes,timezone]);
    if(!available.rowCount)throw new ConflictException("The complete consultation duration does not fit inside the Pandit's published availability.");
    const conflict=await client.query(
     `SELECT id FROM bookings WHERE provider_type='pandit' AND pandit_profile_id=$1
      AND scheduled_at IS NOT NULL AND status IN ('accepted','scheduled','in_progress') AND id<>$3
      AND (slot_duration_minutes IS NULL OR
        (scheduled_at < $2::timestamptz + ($4::int * interval '1 minute')
         AND scheduled_at + (slot_duration_minutes * interval '1 minute') > $2::timestamptz))
      LIMIT 1`,
     [r.pandit_profile_id,r.proposed_scheduled_at,r.booking_id,r.slot_duration_minutes]);
    if(conflict.rowCount)throw new ConflictException("The proposed consultation overlaps another reserved provider slot or an older booking with unknown duration.");
    const moved=await client.query("UPDATE bookings SET scheduled_at=$1,provider_timezone=$2,updated_at=now() WHERE id=$3 AND status='accepted'",[r.proposed_scheduled_at,timezone,r.booking_id]);
    if(!moved.rowCount)throw new ConflictException("Booking is no longer in an accepted state; rescheduling was not applied.");
   }
   await client.query("UPDATE consultation_reschedule_requests SET status=$1,responded_by_user_id=$2,response_reason=$3,responded_at=now() WHERE id=$4",[decision==="accept"?"accepted":"declined",userId,reason||null,requestId]);
   await client.query(
    `INSERT INTO consultation_booking_notifications(booking_id,recipient_user_id,event_type,payload)
     VALUES($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING`,
    [r.booking_id,r.customer_id,decision==="accept"?"reschedule_accepted":"reschedule_declined",JSON.stringify({requestId,bookingNumber:r.booking_number,proposedScheduledAt:r.proposed_scheduled_at,reason:reason||null})]);
   await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,'booking',$3,$4)",[userId,"consultation.reschedule_"+(decision==="accept"?"accepted":"declined"),r.booking_id,JSON.stringify({requestId,customerId:r.customer_id,reason:reason||null})]);
   await client.query("COMMIT");
   return {success:true,requestId,status:decision==="accept"?"accepted":"declined",bookingId:r.booking_id};
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
 }

}
