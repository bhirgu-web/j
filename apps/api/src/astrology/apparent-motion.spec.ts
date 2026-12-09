import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateApparentMotion,classifyApparentMotion,toDegreesMinutesSeconds } from "./apparent-motion";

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


test("apparent direct/retrograde classification agrees with independent Swiss Moshier motion fixtures", () => {
  // Swiss Ephemeris 2.10.03 calc_ut(SEFLG_MOSEPH), central +/- 0.5 day
  // longitude difference. The broad 0.05 deg/day envelope allows cross-engine
  // differences while detecting a reversed sign or major speed regression.
  const fixtures = [
    { body: "mercury", utc: "2024-04-10T00:00:00.000Z", expected: -0.6985753152, status: "retrograde" },
    { body: "venus", utc: "2023-08-01T00:00:00.000Z", expected: -0.3515206248, status: "retrograde" },
    { body: "mars", utc: "2024-12-10T00:00:00.000Z", expected: -0.0408510157, status: "retrograde" },
    { body: "jupiter", utc: "2024-10-15T00:00:00.000Z", expected: -0.0191593787, status: "retrograde" },
    { body: "saturn", utc: "2024-07-01T00:00:00.000Z", expected: -0.0019944559, status: "retrograde" },
  ] as const;

  for (const fixture of fixtures) {
    const result = calculateApparentMotion(fixture.body, new Date(fixture.utc));
    assert.equal(result.status, fixture.status, `${fixture.body} motion status at ${fixture.utc}`);
    assert.ok(
      Math.abs(result.dailyMotionDegrees - fixture.expected) <= 0.05,
      `${fixture.body} daily motion mismatch at ${fixture.utc}: ${result.dailyMotionDegrees} vs ${fixture.expected}`,
    );
  }
});

test("apparent motion reports direct Mercury motion outside the retrograde interval", () => {
  const result = calculateApparentMotion("mercury", new Date("2024-03-01T00:00:00.000Z"));
  assert.equal(result.status, "direct");
  assert.ok(result.dailyMotionDegrees > 0);
});


test("apparent motion changes direction on both sides of independently referenced station epochs", () => {
  // Swiss Ephemeris 2.10.03 Moshier speed sign was used to locate the
  // station epochs. Samples are two days either side, avoiding an assertion
  // about the exact station instant or the helper's stationary threshold.
  const fixtures = [
    { body: "mercury", utc: "2024-03-30T22:14:35.000Z", status: "direct" },
    { body: "mercury", utc: "2024-04-03T22:14:35.000Z", status: "retrograde" },
    { body: "mercury", utc: "2024-04-23T12:54:12.000Z", status: "retrograde" },
    { body: "mercury", utc: "2024-04-27T12:54:12.000Z", status: "direct" },
    { body: "mars", utc: "2024-12-04T23:33:13.000Z", status: "direct" },
    { body: "mars", utc: "2024-12-08T23:33:13.000Z", status: "retrograde" },
    { body: "jupiter", utc: "2024-10-07T07:05:12.000Z", status: "direct" },
    { body: "jupiter", utc: "2024-10-11T07:05:12.000Z", status: "retrograde" },
    { body: "saturn", utc: "2024-06-27T19:06:24.000Z", status: "direct" },
    { body: "saturn", utc: "2024-07-01T19:06:24.000Z", status: "retrograde" },
  ] as const;

  for (const fixture of fixtures) {
    const result = calculateApparentMotion(fixture.body, new Date(fixture.utc));
    assert.equal(result.status, fixture.status, `${fixture.body} station-side status at ${fixture.utc}`);
  }
});


test("classifies direct, retrograde and stationary speeds at both threshold edges", () => {
  const { classifyApparentMotion } = require("./apparent-motion") as typeof import("./apparent-motion");
  assert.equal(classifyApparentMotion(0), "stationary");
  assert.equal(classifyApparentMotion(0.0001), "stationary");
  assert.equal(classifyApparentMotion(-0.0001), "stationary");
  assert.equal(classifyApparentMotion(0.00010001), "direct");
  assert.equal(classifyApparentMotion(-0.00010001), "retrograde");
  assert.throws(() => classifyApparentMotion(Number.NaN), TypeError);
  assert.throws(() => classifyApparentMotion(Number.POSITIVE_INFINITY), TypeError);
});
