import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariActivePeriods } from "./vimshottari-active-periods";

const base={birthUtc:"2000-01-01T12:00:00.000Z",siderealMoonLongitudeDegrees:0,yearLengthDays:360};

test("resolves one active period at every Vimshottari level without full-cycle expansion",()=>{
  const result=calculateVimshottariActivePeriods({...base,atUtc:"2001-01-01T12:00:00.000Z"});
  assert.equal(result.releaseStatus,"research_only");
  assert.equal(result.active.mahadasha.lord,result.startingLord);
  for(const [level,period] of Object.entries(result.active)){
    assert.ok(Date.parse(period.periodStartUtc)<=Date.parse(result.atUtc),level+" starts before target");
    assert.ok(Date.parse(period.periodEndUtc)>Date.parse(result.atUtc),level+" ends after target");
    assert.ok(Date.parse(period.theoreticalStartUtc)<=Date.parse(period.startUtc));
    assert.ok(Date.parse(period.theoreticalEndUtc)>=Date.parse(period.endUtc));
  }
});

test("selects a different Mahadasha at the exact next-period boundary",()=>{
  const timeline=calculateVimshottariActivePeriods({...base,atUtc:"2000-01-01T12:00:00.000Z"});
  const firstEnd=timeline.active.mahadasha.endUtc;
  const next=calculateVimshottariActivePeriods({...base,atUtc:firstEnd});
  assert.notEqual(next.active.mahadasha.lord,timeline.active.mahadasha.lord);
  assert.equal(next.active.mahadasha.startUtc,firstEnd);
});

test("rejects pre-birth and malformed target instants",()=>{
  assert.throws(()=>calculateVimshottariActivePeriods({...base,atUtc:"1999-12-31T00:00:00.000Z"}),/precede birth/);
  assert.throws(()=>calculateVimshottariActivePeriods({...base,atUtc:"2020-01-01"}),/canonical UTC/);
});
