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
  const rates=service();
  await assert.rejects(rates.create("admin-1",{...validBase,pricingMethod:"per_minute",fixedDurationMinutes:null}));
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
