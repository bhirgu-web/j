import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { InrWalletService } from "./inr-wallet.service";
import { ConsultationBillingWorker } from "./consultation-billing.worker";

const sessionId="11111111-1111-4111-8111-111111111111";
const bookingId="22222222-2222-4222-8222-222222222222";
const customerId="33333333-3333-4333-8333-333333333333";
function fixture(options:{
 debit?:{stopRequired:boolean;stopReason?:string|null;balanceAfterPaise:number;debitedPaise:number};
 snapshot?:Record<string,unknown>;balance?:string;locked?:boolean;lastBilledAt?:Date;
}={}){
 const statements:{sql:string;values:unknown[]}[]=[];
 const calls:Record<string,unknown>[]=[];
 const session={
  id:sessionId,booking_id:bookingId,customer_id:customerId,
  last_billed_at:options.lastBilledAt??new Date(Date.now()-61_000),
  inr_rate_snapshot:options.snapshot??{currency:"INR",pricingMethod:"per_minute",pricePaise:1000}
 };
 const client={async query(sql:string,values:unknown[]=[]){
  statements.push({sql,values});
  if(sql.includes("pg_try_advisory_lock"))return {rows:[{locked:options.locked??true}],rowCount:1};
  if(sql.includes("SELECT s.id,s.booking_id"))return {rows:[session],rowCount:1};
  if(sql.includes("UPDATE consultation_coin_sessions"))return {rows:[{id:sessionId,booking_id:bookingId,customer_id:customerId}],rowCount:1};
  return {rows:[],rowCount:1};
 },release(){}};
 const db={
  getPool:()=>({connect:async()=>client}),
  query:async(sql:string,values:unknown[]=[])=>(statements.push({sql,values}),sql.includes("SELECT balance_paise")?{rows:[{balance_paise:options.balance??"2500"}],rowCount:1}:{rows:[],rowCount:1})
 };
 const wallet={async debitConsultationMinute(input:Record<string,unknown>){calls.push(input);return options.debit??{stopRequired:false,stopReason:null,balanceAfterPaise:2500,debitedPaise:1000};}};
 return {worker:new ConsultationBillingWorker(db as unknown as DatabaseService,wallet as unknown as InrWalletService),statements,calls};
}
test("debits one elapsed INR minute using the immutable session price and idempotency key",async()=>{
 const {worker,calls,statements}=fixture();
 const result=await worker.processDueSessions();
 assert.deepEqual(result,{locked:true,processed:1,stopped:0});
 assert.equal(calls.length,1);
 assert.equal(calls[0].amountPaise,1000);
 assert.match(String(calls[0].idempotencyKey),/^consultation:.*:minute:/);
 assert.ok(statements.some(x=>x.sql.includes("pg_advisory_unlock")));
});
test("stops and marks booking complete when wallet cannot fund the next minute",async()=>{
 const {worker,calls,statements}=fixture({debit:{stopRequired:true,stopReason:"balance_exhausted",balanceAfterPaise:0,debitedPaise:0}});
 const result=await worker.processDueSessions();
 assert.equal(result.stopped,1);
 assert.equal(calls.length,1);
 assert.ok(statements.some(x=>x.sql.includes("SET status='ended'")&&x.values.includes("balance_exhausted")));
 assert.ok(statements.some(x=>x.values.includes("balance_exhausted")));
 assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status='completed'")));
 const bookingLockIndex=statements.findIndex(x=>x.sql.includes("SELECT id FROM bookings WHERE id=$1 FOR UPDATE"));
 const sessionEndIndex=statements.findIndex(x=>x.sql.includes("UPDATE consultation_coin_sessions")&&x.sql.includes("SET status='ended'"));
 assert.ok(bookingLockIndex>=0&&sessionEndIndex>bookingLockIndex,"stop path must lock booking before ending session");
});
test("invalid or fixed-duration snapshot is stopped as technical failure without coin debit",async()=>{
 const {worker,calls,statements}=fixture({snapshot:{currency:"INR",pricingMethod:"fixed_duration",pricePaise:49900,fixedDurationMinutes:30}});
 const result=await worker.processDueSessions();
 assert.equal(result.stopped,1);
 assert.equal(calls.length,0);
 assert.ok(statements.some(x=>x.sql.includes("SET status='ended'")&&x.values.includes("technical_failure")));
 assert.ok(statements.some(x=>x.values.includes("billing_error")));
});
test("does not process sessions when another worker owns the advisory lock",async()=>{
 const {worker,calls}=fixture({locked:false});
 const result=await worker.processDueSessions();
 assert.deepEqual(result,{locked:false,processed:0,stopped:0});
 assert.equal(calls.length,0);
});
test("emits one-minute warning when balance covers this minute but not two full minutes",async()=>{
 const {worker,statements}=fixture({lastBilledAt:new Date(),balance:"1500"});
 const result=await worker.processDueSessions();
 assert.equal(result.processed,0);
 assert.ok(statements.some(x=>x.sql.includes("'balance_warning'")));
});
test("catches up elapsed minutes with unique idempotency keys after a delayed worker cycle",async()=>{
 const {worker,calls}=fixture({lastBilledAt:new Date(Date.now()-181_000)});
 const result=await worker.processDueSessions();
 assert.equal(result.processed,3);
 assert.equal(calls.length,3);
 assert.equal(new Set(calls.map(x=>x.idempotencyKey)).size,3);
});
