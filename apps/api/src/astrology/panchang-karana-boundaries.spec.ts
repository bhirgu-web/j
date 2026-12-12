import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateKaranaBoundaries } from "./panchang-karana-boundaries";

test("finds adjacent six-degree karana transitions around an anchor",()=>{
  const result=calculateKaranaBoundaries(new Date("2024-04-08T06:00:00.000Z"),"Asia/Kolkata");
  assert.equal(result.algorithm,"geocentric-elongation-six-degree-bisection-v1");
  assert.ok(result.durationMinutes>180&&result.durationMinutes<24*60);
  assert.ok(Date.parse(result.karanaStart.utcInstant)<Date.parse("2024-04-08T06:00:00.000Z"));
  assert.ok(Date.parse(result.karanaEnd.utcInstant)>Date.parse("2024-04-08T06:00:00.000Z"));
  assert.equal(result.karanaEnd.boundaryElongationDegrees,(result.karanaStart.boundaryElongationDegrees+6)%360);
  assert.match(result.karanaStart.localDateTime,/GMT\+5:30$/);
});

test("rejects invalid instant and timezone",()=>{
  assert.throws(()=>calculateKaranaBoundaries(new Date(Number.NaN),"Asia/Kolkata"),/valid instant/);
  assert.throws(()=>calculateKaranaBoundaries(new Date()," " ),/timezone/);
  assert.throws(()=>calculateKaranaBoundaries(new Date(),"Not/AZone"),/Invalid time zone/);
});
