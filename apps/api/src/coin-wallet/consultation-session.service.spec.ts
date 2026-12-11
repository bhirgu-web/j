import { strict as assert } from "node:assert";
import { after, test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationSessionService } from "./consultation-session.service";


const priorStartEnabled=process.env.CONSULTATION_SESSION_START_ENABLED;
const priorBillingEnabled=process.env.CONSULTATION_BILLING_WORKER_ENABLED;
process.env.CONSULTATION_SESSION_START_ENABLED="true";
process.env.CONSULTATION_BILLING_WORKER_ENABLED="true";
after(()=>{
 if(priorStartEnabled===undefined)delete process.env.CONSULTATION_SESSION_START_ENABLED;else process.env.CONSULTATION_SESSION_START_ENABLED=priorStartEnabled;
 if(priorBillingEnabled===undefined)delete process.env.CONSULTATION_BILLING_WORKER_ENABLED;else process.env.CONSULTATION_BILLING_WORKER_ENABLED=priorBillingEnabled;
});

const bookingId="11111111-1111-4111-8111-111111111111";
const customerId="22222222-2222-4222-8222-222222222222";
const panditUserId="33333333-3333-4333-8333-333333333333";
const sessionId="55555555-5555-4555-8555-555555555555";
function fixture(options:{status?:string;owner?:boolean;rate?:Record<string,unknown>|null;balance?:string;existing?:boolean;mode?:string;providerType?:"pandit"|"jyotishi"}={}){
 const statements:{sql:string;values:unknown[]}[]=[];
 const booking={
  id:bookingId,customer_id:customerId,provider_type:options.providerType??"pandit",
  pandit_profile_id:options.providerType==="jyotishi"?null:"44444444-4444-4444-8444-444444444444",
  pandit_user_id:options.providerType==="jyotishi"?null:panditUserId,
  pandit_status:options.providerType==="jyotishi"?null:"active",
  jyotishi_profile_id:options.providerType==="jyotishi"?"66666666-6666-4666-8666-666666666666":null,
  jyotishi_user_id:options.providerType==="jyotishi"?"77777777-7777-4777-8777-777777777777":null,
  jyotishi_status:options.providerType==="jyotishi"?"active":null,
  status:options.status??"accepted",
  consultation_mode:options.mode??"chat",inr_rate_snapshot:options.rate===undefined?{currency:"INR",pricePaise:1250,pricingMethod:"per_minute"}:options.rate
 };
 const client={async query(sql:string,values:unknown[]=[]){
  statements.push({sql,values});
  if(sql.includes("SELECT b.id,b.customer_id"))return {rows:options.owner===false?[]:[booking],rowCount:options.owner===false?0:1};
  if(sql.includes("SELECT s.id,s.status,s.provider_room_id FROM consultation_coin_sessions"))return {rows:options.existing?[{id:sessionId,status:"active",provider_room_id:"room-1"}]:[],rowCount:options.existing?1:0};
  if(sql.includes("SELECT id,status FROM consultation_coin_sessions"))return {rows:options.existing?[{id:sessionId,status:"active"}]:[],rowCount:options.existing?1:0};
  if(sql.includes("FROM inr_wallets"))return {rows:options.balance==="0"?[]:[{id:"wallet-1",balance_paise:options.balance??"10000"}],rowCount:options.balance==="0"?0:1};
  if(sql.includes("INSERT INTO consultation_coin_sessions"))return {rows:[{id:sessionId,started_at:new Date()}],rowCount:1};
  return {rows:[],rowCount:1};
 },release(){}};
 const db={getPool:()=>({connect:async()=>client})};
 return {service:new ConsultationSessionService(db as unknown as DatabaseService),statements};
}

test("session start is disabled before billing worker and runtime policy approval",async()=>{
 const previousStart=process.env.CONSULTATION_SESSION_START_ENABLED;
 const previousBilling=process.env.CONSULTATION_BILLING_WORKER_ENABLED;
 delete process.env.CONSULTATION_SESSION_START_ENABLED;
 delete process.env.CONSULTATION_BILLING_WORKER_ENABLED;
 const {service,statements}=fixture();
 try{
  await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/not enabled yet/);
  assert.equal(statements.length,0);
 }finally{
  if(previousStart===undefined)delete process.env.CONSULTATION_SESSION_START_ENABLED;else process.env.CONSULTATION_SESSION_START_ENABLED=previousStart;
  if(previousBilling===undefined)delete process.env.CONSULTATION_BILLING_WORKER_ENABLED;else process.env.CONSULTATION_BILLING_WORKER_ENABLED=previousBilling;
 }
});


test("video/audio session start remains blocked until 100ms is enabled and configured",async()=>{
 const previous=process.env.KPFJ_100MS_CALLS_ENABLED;
 delete process.env.KPFJ_100MS_CALLS_ENABLED;
 const {service,statements}=fixture({mode:"video"});
 try{
  await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Video\/audio consultations are disabled/);
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
 }finally{
  if(previous===undefined)delete process.env.KPFJ_100MS_CALLS_ENABLED;else process.env.KPFJ_100MS_CALLS_ENABLED=previous;
 }
});

test("customer starts funded INR per-minute booking and persists INR snapshot",async()=>{
 const {service,statements}=fixture();
 const result=await service.start({kind:"customer",userId:customerId},bookingId);
 assert.equal(result.sessionId,sessionId);
 assert.equal(result.status,"active");
 assert.equal(result.currency,"INR");
 assert.equal(result.pricePaise,1250);
 const insert=statements.find(x=>x.sql.includes("INSERT INTO consultation_coin_sessions"));
 assert.ok(insert);
 assert.ok(insert.sql.includes("provider_type"));
 assert.ok(insert.sql.includes("'pandit'"));
 assert.ok(insert.sql.includes("inr_rate_snapshot"));
 assert.equal(insert.values[4],JSON.stringify({currency:"INR",pricePaise:1250,pricingMethod:"per_minute"}));
 assert.ok(statements.some(x=>x.sql.includes("UPDATE inr_wallets SET balance_paise")));
 assert.ok(statements.some(x=>x.sql.includes("INSERT INTO inr_wallet_transactions")&&x.values.includes("consultation:"+sessionId+":minute:initial")));
 assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status='in_progress'")));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("Jyotishi-owned bookings fail closed until provider-aware session billing and transport are implemented",async()=>{
 const {service,statements}=fixture({providerType:"jyotishi"});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Jyotishi session billing and transport are not enabled/);
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
 assert.ok(!statements.some(x=>x.sql.includes("UPDATE inr_wallets SET balance_paise")));
});

test("rejects start when INR wallet cannot fund one full minute",async()=>{
 const {service,statements}=fixture({balance:"0"});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/insufficient for the first consultation minute/);
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
});
test("fixed-duration INR session remains blocked pending upfront debit and refund policy",async()=>{
 const {service,statements}=fixture({rate:{currency:"INR",pricePaise:49900,pricingMethod:"fixed_duration",fixedDurationMinutes:30}});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Fixed-duration sessions remain disabled/);
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
});
test("legacy coin booking cannot start in INR session flow",async()=>{
 const {service,statements}=fixture({rate:null});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Legacy coin-priced bookings cannot start/);
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
});
test("unassigned Pandit or another customer cannot start the booking",async()=>{
 const {service,statements}=fixture({owner:false});
 await assert.rejects(()=>service.start({kind:"pandit",userId:"other"},bookingId));
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
});
test("only accepted bookings can be started",async()=>{
 const {service}=fixture({status:"requested"});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Only an accepted/);
});
test("existing session cannot be silently restarted",async()=>{
 const {service,statements}=fixture({existing:true});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/already exists/);
 assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status='in_progress'")));
});
test("invalid booking IDs are rejected before database access",async()=>{
 const {service,statements}=fixture();
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},"bad"),/Invalid booking ID/);
 assert.equal(statements.length,0);
});

test("customer can interrupt their active consultation with outbox, notifications and audit but no automatic refund",async()=>{
 const {service,statements}=fixture({status:"in_progress",existing:true});
 const result=await service.interrupt({kind:"customer",userId:customerId},bookingId);
 assert.equal(result.status,"interrupted");
 assert.equal(result.stopReason,"customer_ended");
 assert.ok(statements.some(x=>x.sql.includes("SET status='interrupted'")&&x.values.includes("customer_ended")));
 assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status='completed'")));
 assert.ok(statements.some(x=>x.sql.includes("'session_interrupted'")));
 const notice=statements.find(x=>x.sql.includes("INSERT INTO consultation_booking_notifications"));
 assert.ok(notice);
 assert.ok(notice.sql.includes("'consultation_interrupted'"));
 assert.ok(statements.some(x=>x.sql.includes("consultation.session_interrupted")));
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO inr_wallet_transactions")));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("assigned Pandit can interrupt own active consultation",async()=>{
 const {service,statements}=fixture({status:"in_progress",existing:true});
 const result=await service.interrupt({kind:"pandit",userId:panditUserId},bookingId);
 assert.equal(result.stopReason,"pandit_ended");
 assert.ok(statements.some(x=>x.sql.includes("SET status='interrupted'")&&x.values.includes("pandit_ended")));
});
test("another Pandit cannot interrupt a consultation they do not own",async()=>{
 const {service,statements}=fixture({status:"in_progress",existing:true});
 await assert.rejects(()=>service.interrupt({kind:"pandit",userId:"88888888-8888-4888-8888-888888888888"},bookingId),/not assigned to your Pandit account/);
 assert.ok(!statements.some(x=>x.sql.includes("SET status='interrupted'")));
});
test("interruption requires an active session and is not repeatable",async()=>{
 const {service,statements}=fixture({status:"in_progress",existing:false});
 await assert.rejects(()=>service.interrupt({kind:"customer",userId:customerId},bookingId),/active consultation session was not found/);
 assert.ok(!statements.some(x=>x.sql.includes("SET status='interrupted'")));
});
test("another customer cannot interrupt a consultation",async()=>{
 const {service,statements}=fixture({status:"in_progress",existing:true});
 await assert.rejects(()=>service.interrupt({kind:"customer",userId:"88888888-8888-4888-8888-888888888888"},bookingId),/does not belong to your account/);
 assert.ok(!statements.some(x=>x.sql.includes("SET status='interrupted'")));
});
