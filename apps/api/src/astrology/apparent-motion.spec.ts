import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateApparentMotion,toDegreesMinutesSeconds } from "./apparent-motion";

test("calculates finite apparent motion for planets and identifies valid direction labels",()=>{
  for(const body of ["mercury","venus","mars","jupiter","saturn"] as const) {
    const motion=calculateApparentMotion(body,new Date("2026-01-01T00:00:00.000Z"));
    assert.ok(Number.isFinite(motion.dailyMotionDegrees));
    assert.ok(["direct","retrograde","stationary"].includes(motion.status));
    assert.equal(motion.sampleSpanDays,1);
  }
});

test("formats degrees, minutes and seconds with carry handling",()=>{
  assert.deepEqual(toDegreesMinutesSeconds(12+34/60+59.9/3600),{sign:"+",degrees:12,minutes:35,seconds:0});
  assert.deepEqual(toDegreesMinutesSeconds(-0.5),{sign:"-",degrees:0,minutes:30,seconds:0});
  assert.throws(()=>toDegreesMinutesSeconds(Number.NaN),TypeError);
});
