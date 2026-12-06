import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationBookingService } from "./consultation-booking.service";

const serviceId="11111111-1111-4111-8111-111111111111";
const panditId="22222222-2222-4222-8222-222222222222";
const customerId="33333333-3333-4333-8333-333333333333";
function fixture(balance="100") {
  const statements:{sql:string;values:unknown[]}[]=[];
  const client={
    async query(sql:string,values:unknown[]=[]){
      statements.push({sql,values});
      if(sql.includes("SELECT s.id,s.name"))return {rows:[{id:serviceId,name:"Jyotish Consultation",base_price_paise:"0",duration_minutes:30}],rowCount:1};
      if(sql.includes("SELECT id,coins_per_unit"))return {rows:[{id:"44444444-4444-4444-8444-444444444444",coins_per_unit:"3",minimum_start_balance_coins:"30",warning_before_end_seconds:60,billing_unit:"per_minute"}],rowCount:1};
      if(sql.includes("SELECT balance_coins"))return {rows:balance==="0"?[]:[{balance_coins:balance}],rowCount:balance==="0"?0:1};
      if(sql.includes("INSERT INTO bookings"))return {rows:[{id:"55555555-5555-4555-8555-555555555555",booking_number:"KPFJ-20261206-ABCDEF1234",status:"requested",service_id:serviceId,pandit_profile_id:panditId,consultation_mode:"video",minimum_start_balance_coins:"30",scheduled_at:null,created_at:new Date()}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release(){}
  };
  const db={
    getPool:()=>({connect:async()=>client}),
    query:async(sql:string,values:unknown[]=[])=>(client.query(sql,values))
  };
  return {service:new ConsultationBookingService(db as unknown as DatabaseService),statements};
}
test("creates a requested consultation booking with rate snapshot and no premature billing",async()=>{
  const {service,statements}=fixture();
  const result=await service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video"});
  assert.equal(result.status,"requested");
  assert.equal(result.minimumStartBalanceCoins,30);
  assert.equal(result.rateSnapshot.coinsPerUnit,3);
  assert.ok(statements.some(x=>x.sql.includes("INSERT INTO bookings")&&x.values[7]==="video"));
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("rejects a customer whose balance is below the configured minimum",async()=>{
  const {service,statements}=fixture("10");
  await assert.rejects(()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"audio"}),/Insufficient coins/);
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO bookings")));
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
});
test("validates service, Pandit and consultation mode before database access",async()=>{
  const {service,statements}=fixture();
  await assert.rejects(()=>service.create(customerId,{serviceId:"bad",panditProfileId:panditId,consultationMode:"video"}),/valid service/);
  await assert.rejects(()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"phone"}),/video, audio or chat/);
  assert.equal(statements.length,0);
});
