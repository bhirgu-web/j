import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { canSignInAsPandit, isOtpVerificationRateLimited, PanditOtpService } from "./pandit-otp.service";

test("normalizes Indian Pandit mobile numbers to +91 E.164",()=>{
 const service=new PanditOtpService({} as never,{} as never);
 const normalize=(service as unknown as {normalizePhone(value:unknown):string}).normalizePhone.bind(service);
 assert.equal(normalize("9876543210"),"+919876543210");
 assert.equal(normalize("+91 98765-43210"),"+919876543210");
 assert.equal(normalize("919876543210"),"+919876543210");
});
test("rejects invalid or non-Indian mobile numbers",()=>{
 const service=new PanditOtpService({} as never,{} as never);
 const normalize=(service as unknown as {normalizePhone(value:unknown):string}).normalizePhone.bind(service);
 for(const value of ["1234567890","5876543210","+1 2025550100","",null,9876543210])assert.throws(()=>normalize(value));
});
test("Pandit OTP HMAC requires a strong secret and is deterministic",()=>{
 const service=new PanditOtpService({} as never,{} as never);
 process.env.OTP_HASH_SECRET="test-only-secret-with-at-least-32-characters";
 const hash=(service as unknown as {hash(value:string):string}).hash.bind(service);
 const first=hash("+919876543210:123456");
 assert.match(first,/^[a-f0-9]{64}$/);assert.equal(hash("+919876543210:123456"),first);assert.notEqual(hash("+919876543210:123457"),first);
 delete process.env.OTP_HASH_SECRET;delete process.env.AUTH_TOKEN_SECRET;
 assert.throws(()=>hash("anything"),ServiceUnavailableException);
});
test("Pandit OTP cannot enroll customer, staff, suspended, or mixed-role accounts",()=>{
 assert.equal(canSignInAsPandit("active",["pandit"]),true);
 assert.equal(canSignInAsPandit("active",[]),false);
 assert.equal(canSignInAsPandit("active",["customer"]),false);
 assert.equal(canSignInAsPandit("active",["admin"]),false);
 assert.equal(canSignInAsPandit("active",["pandit","customer"]),false);
 assert.equal(canSignInAsPandit("suspended",["pandit"]),false);
});

test("verifyOtp accepts only exactly six decimal digits before touching the database",async()=>{
 const untouched={getPool(){throw new Error("database should not be reached");}} as never;
 const service=new PanditOtpService(untouched,{} as never);
 for(const otp of ["12345","1234567","12a456","\\\\d1234",123456,null]){
  await assert.rejects(()=>service.verifyOtp("9876543210",otp));
 }
 const reached={getPool(){return {connect:async()=>{throw new Error("database reached");}};}} as never;
 const validService=new PanditOtpService(reached,{} as never);
 await assert.rejects(()=>validService.verifyOtp("9876543210","123456"),/database reached/);
});

test("Pandit OTP verification is capped at five failed attempts per phone in a rolling hour",()=>{
 const now=Date.now();
 assert.equal(isOtpVerificationRateLimited(new Date(now-30*60*1000),5,now),true);
 assert.equal(isOtpVerificationRateLimited(new Date(now-30*60*1000),4,now),false);
 assert.equal(isOtpVerificationRateLimited(new Date(now-61*60*1000),5,now),false);
});

test("Pandit development OTP is enabled only for the exact staging API environment", () => {
  const service = new PanditOtpService({} as never, {} as never);
  const enabled = (service as unknown as { devOtpEnabled(): boolean }).devOtpEnabled.bind(service);
  const keys = ["APP_ENV", "OTP_DEV_MODE", "RENDER_SERVICE_NAME"] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.APP_ENV = "staging";
    process.env.OTP_DEV_MODE = "true";
    process.env.RENDER_SERVICE_NAME = "kpfj-staging-api-qxli";
    assert.equal(enabled(), true);
    for (const [key, value] of [["APP_ENV", "production"], ["APP_ENV", "development"], ["OTP_DEV_MODE", "false"], ["RENDER_SERVICE_NAME", "another-service"]] as const) {
      process.env.APP_ENV = "staging";
      process.env.OTP_DEV_MODE = "true";
      process.env.RENDER_SERVICE_NAME = "kpfj-staging-api-qxli";
      process.env[key] = value;
      assert.equal(enabled(), false, `must reject ${key}=${value}`);
    }
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key]!;
    }
  }
});
