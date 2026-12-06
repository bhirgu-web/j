import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { CoinWalletService } from "./coin-wallet.service";
import { ConsultationBillingWorker } from "./consultation-billing.worker";

function fixture(input:{billingUnit?:string;lastBilledAt?:Date;balance?:string;stopRequired?:boolean}={}){
 const sql:string[]=[];
 const calls:unknown[]=[];
 let currentBalance=BigInt(input.balance??"9");
 const session={id:"session-1",booking_id:"booking-1",customer_id:"customer-1",last_billed_at:input.lastBilledAt??new Date(Date.now()-61_000),rate_snapshot:{billingUnit:input.billingUnit??"per_minute",coinsPerUnit:3},balance_coins:input.balance??"9"};
 const lockClient={async query(q:string){sql.push(q);if(q.includes("pg_try_advisory_lock"))return {rows:[{locked:true}],rowCount:1};if(q.includes("SELECT s.id"))return {rows:[session],rowCount:1};return {rows:[],rowCount:1};},release(){}};
 const db={
  getPool:()=>({connect:async()=>lockClient}),
  query:async(q:string,values:unknown[]=[])=>(sql.push(q),calls.push(values),q.includes("SELECT balance_coins")?{rows:[{balance_coins:currentBalance.toString()}],rowCount:1}:{rows:[],rowCount:1})
 };
 const wallet={spendForConsultation:async(arg:unknown)=>{calls.push(arg);const debit=arg as {amountCoins:number};if(!(input.stopRequired??false))currentBalance-=BigInt(debit.amountCoins);return {stopRequired:input.stopRequired??currentBalance===0n};}};
 return {worker:new ConsultationBillingWorker(db as unknown as DatabaseService,wallet as unknown as CoinWalletService),sql,calls};
}
test("charges one due per-minute unit and records one-minute warning when one unit remains",async()=>{
 const f=fixture({balance:"6"});
 const result=await f.worker.processDueSessions();
 assert.deepEqual(result,{locked:true,processed:1});
 const debit=f.calls.find(x=>typeof x==="object"&&x!==null&&"amountCoins" in x) as {amountCoins:number;idempotencyKey:string;billingPeriodEndAt:Date};
 assert.equal(debit.amountCoins,3);
 assert.match(debit.idempotencyKey,/session-1:minute:/);
 assert.ok(debit.billingPeriodEndAt instanceof Date);
 assert.ok(f.sql.some(x=>x.includes("'balance_warning'")));
});
test("catches up every elapsed minute after a delayed worker cycle",async()=>{
 const f=fixture({balance:"30",lastBilledAt:new Date(Date.now()-181_000)});
 const result=await f.worker.processDueSessions();
 assert.deepEqual(result,{locked:true,processed:3});
 const debits=f.calls.filter(x=>typeof x==="object"&&x!==null&&"amountCoins" in x) as Array<{amountCoins:number;idempotencyKey:string}>;
 assert.equal(debits.length,3);
 assert.equal(new Set(debits.map(x=>x.idempotencyKey)).size,3);
 assert.equal(f.sql.some(x=>x.includes("'balance_warning'")),false);
});
test("catch-up stops immediately when the wallet is exhausted",async()=>{
 const f=fixture({balance:"6",lastBilledAt:new Date(Date.now()-181_000)});
 const result=await f.worker.processDueSessions();
 assert.deepEqual(result,{locked:true,processed:2});
 const debits=f.calls.filter(x=>typeof x==="object"&&x!==null&&"amountCoins" in x);
 assert.equal(debits.length,2);
 assert.equal(f.sql.some(x=>x.includes("'balance_warning'")),false);
});
test("enqueues warning when only one billing unit remains before next tick",async()=>{
 const f=fixture({lastBilledAt:new Date(),balance:"3"});
 const result=await f.worker.processDueSessions();
 assert.deepEqual(result,{locked:true,processed:0});
 assert.ok(f.sql.some(x=>x.includes("'balance_warning'")));
});
test("warning is queued when the remaining balance funds no more than one minute",async()=>{
 const f=fixture({lastBilledAt:new Date(),balance:"4"});
 await f.worker.processDueSessions();
 assert.ok(f.sql.some(x=>x.includes("'balance_warning'")));
});
test("unsupported billing units are blocked and flagged for reconciliation",async()=>{
 const f=fixture({billingUnit:"per_message"});
 await f.worker.processDueSessions();
 assert.ok(f.sql.some(x=>x.includes("reconciliation_required")));
 assert.ok(f.sql.some(x=>x.includes("'billing_error'")));
 assert.equal(f.calls.some(x=>typeof x==="object"&&x!==null&&"amountCoins" in x),false);
});
test("a stop-required debit does not enqueue a late balance warning",async()=>{
 const f=fixture({balance:"3",stopRequired:true});
 await f.worker.processDueSessions();
 assert.equal(f.sql.some(x=>x.includes("'balance_warning'")),false);
});
