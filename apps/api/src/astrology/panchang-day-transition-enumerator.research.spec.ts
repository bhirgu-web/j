import assert from "node:assert/strict";
import test from "node:test";
import { enumeratePanchangDayTransitionsResearch } from "./panchang-day-transition-enumerator.research";

test("enumerates all four limb transitions within a resolved local civil-day interval", () => {
  const result = enumeratePanchangDayTransitionsResearch({
    startUtc: "2024-04-07T18:30:00.000Z",
    endUtc: "2024-04-08T18:30:00.000Z",
    timeZone: "Asia/Kolkata",
  });

  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.startUtc, "2024-04-07T18:30:00.000Z");
  assert.equal(result.endUtc, "2024-04-08T18:30:00.000Z");
  assert.ok(result.transitions.length >= 4);
  assert.deepEqual(
    [...result.transitions].sort((a, b) => Date.parse(a.utcInstant) - Date.parse(b.utcInstant)),
    result.transitions,
  );
  for (const limb of ["tithi", "karana", "yoga", "nakshatra"] as const) {
    assert.ok(result.transitions.some((item) => item.limb === limb), limb + " transition expected");
  }
  for (const item of result.transitions) {
    const instant = Date.parse(item.utcInstant);
    assert.ok(instant > Date.parse(result.startUtc));
    assert.ok(instant <= Date.parse(result.endUtc));
    assert.ok(item.localDateTime.includes("2024-04-"));
  }
});

test("accepts non-24-hour civil-day intervals and rejects invalid UTC boundaries", () => {
  const invalidZone = () => enumeratePanchangDayTransitionsResearch({
    startUtc: "2024-04-07T18:30:00.000Z",
    endUtc: "2024-04-08T17:30:00.000Z",
    timeZone: "Not/AZone",
  });
  assert.throws(invalidZone);
  assert.throws(() => enumeratePanchangDayTransitionsResearch({
    startUtc: "2024-04-07",
    endUtc: "2024-04-08T18:30:00.000Z",
    timeZone: "Asia/Kolkata",
  }), /canonical ISO UTC/);
  assert.throws(() => enumeratePanchangDayTransitionsResearch({
    startUtc: "2024-04-08T18:30:00.000Z",
    endUtc: "2024-04-07T18:30:00.000Z",
    timeZone: "Asia/Kolkata",
  }), /later canonical ISO UTC/);
});


test("enumerates 23-hour and 25-hour DST civil days without assuming 24 hours", () => {
  const spring = enumeratePanchangDayTransitionsResearch({
    startUtc: "2024-03-10T05:00:00.000Z",
    endUtc: "2024-03-11T04:00:00.000Z",
    timeZone: "America/New_York",
  });
  const autumn = enumeratePanchangDayTransitionsResearch({
    startUtc: "2024-11-03T04:00:00.000Z",
    endUtc: "2024-11-04T05:00:00.000Z",
    timeZone: "America/New_York",
  });
  assert.equal((Date.parse(spring.endUtc) - Date.parse(spring.startUtc)) / 3_600_000, 23);
  assert.equal((Date.parse(autumn.endUtc) - Date.parse(autumn.startUtc)) / 3_600_000, 25);
  assert.equal(spring.releaseStatus, "research_only");
  assert.equal(autumn.releaseStatus, "research_only");
});
