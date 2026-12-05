import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationSessionService } from "./consultation-session.service";

const bookingId="11111111-1111-4111-8111-111111111111";
const customerId="22222222-2222-4222-8222-222222222222";
const panditUserId="33333333-3333-4333-8333-333333333333";
function fixture(options:{status?:string;balance?:string;owner?:boolean;prior?:boolean;active?:boolean}={}){
 const statements:{sql:string;values:unknown[]}[]=[];
 const booking={id:bookingId,customer_id:customerId,pandit_profile_id:"44444444-4444-4444-8444-444444444444",pandit_user_id:panditUserId,pandit_status:"active",status:options.status??"accepted",scheduled_at:null,consultation_mode:"video",minimum_start_balance_coins:"30",coin_rate_snapshot:{coinsPerUnit:3,billingUnit:"per_minute"}};
 const client={async query(sql:string,values:unknown[]=[]){
  statements.push({sql,values});
  if(sql.includes("SELECT b.id,b.customer_id"))return {rows:options.owner===false?[]:[booking],rowCount:options.owner===false?0:1};
  if(sql.includes("SELECT id,started_at,status FROM consultation_coin_sessions"))return {rows:options.active===false?[]:[{id:"55555555-5555-4555-8555-555555555555",started_at:new Date(),status:"active"}],rowCount:options.active===false?0:1};
  if(sql.includes("SELECT id,status FROM consultation_coin_sessions"))return {rows:options.prior?[{id:"55555555-5555-4555-8555-555555555555",status:"ended"}]:[],rowCount:options.prior?1:0};
  if(sql.includes("SELECT id,balance_coins"))return {rows:options.balance==="0"?[]:[{id:"66666666-6666-4666-8666-666666666666",balance_coins:options.balance??"100"}],rowCount:options.balance==="0"?0:1};
  if(sql.includes("INSERT INTO consultation_coin_sessions"))return {rows:[{id:"55555555-5555-4555-8555-555555555555",started_at:new Date()}],rowCount:1};
  return {rows:[],rowCount:1};
 },release(){}};
 const db={getPool:()=>({connect:async()=>client})};
 return {service:new ConsultationSessionService(db as unknown as DatabaseService),statements};
}
test("customer can start an accepted booking once after minimum wallet check",async()=>{
 const {service,statements}=fixture();
 const result=await service.start({kind:"customer",userId:customerId},bookingId);
 assert.equal(result.status,"active");assert.equal(result.duplicate,false);
 assert.ok(statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
 assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status='in_progress'")));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("assigned Pandit can start the accepted booking",async()=>{
 const {service}=fixture();
 const result=await service.start({kind:"pandit",userId:panditUserId},bookingId);
 assert.equal(result.status,"active");
});
test("unassigned Pandit or another customer cannot start the booking",async()=>{
 const {service,statements}=fixture({owner:false});
 await assert.rejects(()=>service.start({kind:"pandit",userId:"other"},bookingId));
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
});
test("session start rejects insufficient balance without creating session",async()=>{
 const {service,statements}=fixture({balance:"10"});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/Insufficient coins/);
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
});
test("retries return the existing active session instead of creating another",async()=>{
 const {service,statements}=fixture({status:"in_progress",active:true});
 const result=await service.start({kind:"customer",userId:customerId},bookingId);
 assert.equal(result.duplicate,true);
 assert.equal(statements.filter(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")).length,0);
});
test("ended session cannot be silently restarted",async()=>{
 const {service,statements}=fixture({prior:true});
 await assert.rejects(()=>service.start({kind:"customer",userId:customerId},bookingId),/already exists/);
 assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO consultation_coin_sessions")));
});
