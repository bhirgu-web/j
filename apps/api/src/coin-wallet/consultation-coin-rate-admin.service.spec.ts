import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationCoinRateAdminService } from "./consultation-coin-rate-admin.service";

const serviceId="11111111-1111-4111-8111-111111111111";
const rateId="22222222-2222-4222-8222-222222222222";
function fixture(duplicate=false){
 const statements:{sql:string;values:unknown[]}[]=[];
 const database={async query(sql:string,values:unknown[]=[]){
  statements.push({sql,values});
  if(sql.includes("SELECT id,name,slug"))return {rows:[{id:serviceId,name:"Jyotish Consultation",slug:"jyotish-consultation",is_published:true}],rowCount:1};
  if(sql.includes("SELECT id,public_name"))return {rows:[{id:rateId,public_name:"Verified Pandit",verification_status:"active"}],rowCount:1};
  if(sql.includes("INSERT INTO consultation_coin_rates")){
   if(duplicate){const error=Object.assign(new Error("duplicate"),{code:"23505"});throw error;}
   return {rows:[{id:rateId,service_id:values[0],pandit_profile_id:values[1],consultation_mode:values[2],billing_unit:values[3],coins_per_unit:values[4],minimum_start_balance_coins:values[5],warning_before_end_seconds:60,is_active:values[6],created_at:new Date(),updated_at:new Date()}],rowCount:1};
  }
  if(sql.includes("INSERT INTO audit_logs"))return {rows:[],rowCount:1};
  throw new Error("Unexpected SQL: "+sql);
 }};
 return {service:new ConsultationCoinRateAdminService(database as unknown as DatabaseService),statements};
}
test("lists selectable services and only verified/active Pandit profiles",async()=>{
 const {service,statements}=fixture();const result=await service.listOptions();
 assert.equal(result.services[0].id,serviceId);assert.equal(result.pandits[0].publicName,"Verified Pandit");
 assert.ok(statements.some(x=>x.sql.includes("verification_status IN ('verified','active')")));
});
test("creates a rate with a fixed 60-second warning and records audit",async()=>{
 const {service,statements}=fixture();
 const result=await service.create("admin-1",{serviceId,panditProfileId:null,consultationMode:"video",billingUnit:"per_minute",coinsPerUnit:3,minimumStartBalanceCoins:30,isActive:false});
 assert.equal(result.warningBeforeEndSeconds,60);assert.equal(result.coinsPerUnit,3);assert.equal(result.isActive,false);
 assert.ok(statements.some(x=>x.sql.includes("INSERT INTO audit_logs")&&x.values[1]==="consultation_coin_rate.created"));
});
test("rejects invalid consultation modes, non-integer coin rates and duplicate scopes",async()=>{
 const {service}=fixture();
 await assert.rejects(()=>service.create("admin-1",{serviceId,consultationMode:"phone",billingUnit:"per_minute",coinsPerUnit:2,minimumStartBalanceCoins:10}),/video, audio or chat/);
 await assert.rejects(()=>service.create("admin-1",{serviceId,consultationMode:"audio",billingUnit:"per_minute",coinsPerUnit:1.5,minimumStartBalanceCoins:10}),/positive whole number/);
 const duplicate=fixture(true);
 await assert.rejects(()=>duplicate.service.create("admin-1",{serviceId,consultationMode:"chat",billingUnit:"per_message",coinsPerUnit:2,minimumStartBalanceCoins:10}),/already exists/);
});
