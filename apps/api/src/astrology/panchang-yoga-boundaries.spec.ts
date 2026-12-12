import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateYogaBoundaries } from "./panchang-yoga-boundaries";

test("finds adjacent Nitya Yoga boundaries around a local sunrise anchor",()=>{
  const anchor=new Date("2024-04-08T00:30:00.000Z");
  const result=calculateYogaBoundaries(anchor,"Asia/Kolkata");
  assert.equal(result.algorithm,"geocentric-sidereal-sun-moon-sum-bisection-v1");
  assert.ok(result.durationMinutes>8*60&&result.durationMinutes<40*60);
  assert.ok(Date.parse(result.yogaStart.utcInstant)<anchor.getTime());
  assert.ok(Date.parse(result.yogaEnd.utcInstant)>anchor.getTime());
  assert.ok(result.ordinal>=1&&result.ordinal<=27);
  assert.match(result.yogaStart.localDateTime,/GMT\+5:30$/);
});

test("rejects invalid instant and timezone",()=>{
  assert.throws(()=>calculateYogaBoundaries(new Date(Number.NaN),"Asia/Kolkata"),/valid instant/);
  assert.throws(()=>calculateYogaBoundaries(new Date()," "),/timezone/);
  assert.throws(()=>calculateYogaBoundaries(new Date(),"Not/AZone"),/Invalid time zone/);
});
