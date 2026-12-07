import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationSessionService } from "./consultation-session.service";

const bookingId="11111111-1111-4111-8111-111111111111";
const customerId="22222222-2222-4222-8222-222222222222";
const panditUserId="33333333-3333-4333-8333-333333333333";
function fixture(options:{status?:string;owner?:boolean;rate?:Record<string,unknown>|null}={}){
 const statements:{sql:string;values:unknown[]}[]=[];
 const booking={
  id:bookingId,customer_id:customerId,pandit_profile_id:"44444444-4444-4444-8444-444444444444",
  pandit_user_id:panditUserId,pandit_status:"active",status:options.status??"accepted",
  consultation_mode:"video",inr_rate_snapshot:options.rate===undefined?{currency:"INR",pricePaise:1250,pricingMethod:"per_minute"}:options.rate
 };
 const client={async query(sql:string,values:unknown[]=[]){
  statements.push({sql,values});
  if(sql.includes("SELECT b.id,b.customer_id"))return {rows:options.owner===false?[]:[booking],rowCount:options.owner===false?0:1};
  return {rows:[],rowCount:1};
 },release(){}};
 const db={getPool:()=>({connect:async()=>client})};
 return {service:new ConsultationSessionService(db as unknown as DatabaseService),statements};
}
test("INR per-minute booking cannot start before INR billing worker and transport enforcement are enabled",async()=>{
 const {service,statements}=fixture();
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/INR session billing and transport enforcement are not enabled/);
 assert.ok(!statements.some(x=>x.sql.includes("consultation_coin_sessions")));
 assert.ok(!statements.some(x=>x.sql.includes("coin_wallets")));
 assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
});
test("fixed-duration INR booking remains blocked until debit and refund rules are implemented",async()=>{
 const {service,statements}=fixture({rate:{currency:"INR",pricePaise:49900,pricingMethod:"fixed_duration",fixedDurationMinutes:30}});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Fixed-duration sessions remain disabled/);
 assert.ok(!statements.some(x=>x.sql.includes("consultation_coin_sessions")));
});
test("legacy coin-priced booking cannot start through the old coin billing path",async()=>{
 const {service,statements}=fixture({rate:null});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Legacy coin-priced bookings cannot start/);
 assert.ok(!statements.some(x=>x.sql.includes("consultation_coin_sessions")));
});
test("unassigned Pandit or another customer cannot start the booking",async()=>{
 const {service,statements}=fixture({owner:false});
 await assert.rejects(()=>service.start({kind:"pandit",userId:"other"},bookingId));
 assert.ok(!statements.some(x=>x.sql.includes("consultation_coin_sessions")));
});
test("only accepted bookings can be started",async()=>{
 const {service}=fixture({status:"requested"});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Only an accepted/);
});
test("invalid booking IDs are rejected before database access",async()=>{
 const {service,statements}=fixture();
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},"bad"),/Invalid booking ID/);
 assert.equal(statements.length,0);
});
