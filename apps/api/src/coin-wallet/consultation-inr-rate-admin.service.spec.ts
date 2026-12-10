import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationInrRateAdminService } from "./consultation-inr-rate-admin.service";

const service=()=>{
  const database={query:async()=>{throw new Error("database should not be called");}} as unknown as DatabaseService;
  return new ConsultationInrRateAdminService(database);
};
const validBase={
  serviceId:"11111111-1111-4111-8111-111111111111",
  panditProfileId:null,
  consultationMode:"video",
  pricePaise:2500,
};

test("INR per-minute rate accepts integer paise and no fixed duration",async()=>{
  const calls:string[]=[];
  const row={
    id:"22222222-2222-4222-8222-222222222222",service_id:validBase.serviceId,
    pandit_profile_id:null,consultation_mode:"video",pricing_method:"per_minute",
    price_paise:2500,fixed_duration_minutes:null,max_slot_duration_minutes:null,is_active:false,
    created_at:new Date(0),updated_at:new Date(0),
  };
  const database={query:async(sql:string)=>{
    calls.push(sql);
    return {rows:sql.includes("INSERT INTO consultation_inr_rates")?[row]:[]};
  }} as unknown as DatabaseService;
  const rates=new ConsultationInrRateAdminService(database);
  const result=await rates.create("admin-1",{...validBase,pricingMethod:"per_minute"});
  assert.equal(result.pricePaise,2500);
  assert.equal(result.priceRupees,25);
  assert.equal(result.fixedDurationMinutes,null);
  assert.equal(calls.length,2);
});

test("active per-minute rates require an explicitly configured maximum slot duration",async()=>{
  const rates=service();
  await assert.rejects(
    rates.create("admin-1",{...validBase,pricingMethod:"per_minute",isActive:true}),
    /Admin-configured maximum slot duration/,
  );
  await assert.rejects(
    rates.create("admin-1",{...validBase,pricingMethod:"per_minute",isActive:true,maxSlotDurationMinutes:null}),
    /Admin-configured maximum slot duration/,
  );
  await assert.rejects(
    rates.create("admin-1",{...validBase,pricingMethod:"per_minute",maxSlotDurationMinutes:1441}),
    /Maximum slot duration must be null or a whole number/,
  );
});

test("INR rate rejects decimal, zero and unsafe paise amounts",async()=>{
  const rates=service();
  for(const pricePaise of [10.5,0,-100,Number.MAX_SAFE_INTEGER+1]){
    await assert.rejects(
      rates.create("admin-1",{...validBase,pricingMethod:"per_minute",pricePaise}),
      /positive integer number of paise/,
    );
  }
});

test("INR fixed-duration rate requires a positive whole-minute duration",async()=>{
  const rates=service();
  for(const fixedDurationMinutes of [undefined,0,-1,1.5,1441]){
    await assert.rejects(
      rates.create("admin-1",{...validBase,pricingMethod:"fixed_duration",fixedDurationMinutes}),
      /Fixed duration must be a whole number/,
    );
  }
});

test("INR per-minute rate rejects a fixed duration",async()=>{
  const rates=service();
  await assert.rejects(
    rates.create("admin-1",{...validBase,pricingMethod:"per_minute",fixedDurationMinutes:30}),
    /cannot have a fixed duration/,
  );
});

test("INR rate rejects unsupported consultation modes and pricing methods",async()=>{
  const rates=service();
  await assert.rejects(
    rates.create("admin-1",{...validBase,consultationMode:"whatsapp",pricingMethod:"per_minute"}),
    /Consultation mode must be video, audio or chat/,
  );
  await assert.rejects(
    rates.create("admin-1",{...validBase,pricingMethod:"coin"}),
    /Pricing method must be per_minute or fixed_duration/,
  );
});
