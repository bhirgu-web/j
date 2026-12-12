import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculatePanchangLunationResearch } from "./panchang-lunation.research";

test("finds the lunation around the April 2024 solar-eclipse new moon", () => {
  const result = calculatePanchangLunationResearch(new Date("2024-04-08T18:00:00.000Z"), "Asia/Kolkata");
  const previous = Date.parse(result.previousNewMoon.utcInstant);
  const next = Date.parse(result.nextNewMoon.utcInstant);
  const anchor = Date.parse(result.referenceUtc);
  assert.ok(previous < anchor && anchor < next);
  assert.ok(result.durationHours >= 600 && result.durationHours <= 800);
  assert.ok(Math.abs(previous - Date.parse("2024-04-08T18:21:00.000Z")) < 2 * 60 * 60 * 1000);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.monthNaming, "not_assigned");
  assert.equal(result.intercalationStatus, "regular_candidate");
  assert.ok(result.solarIngresses.length >= 1);
  assert.match(result.previousNewMoon.localDateTime, /GMT\+5:30/);
});

test("rejects invalid instant and timezone", () => {
  assert.throws(() => calculatePanchangLunationResearch(new Date("invalid"), "Asia/Kolkata"), /valid UTC instant/);
  assert.throws(() => calculatePanchangLunationResearch(new Date("2024-04-08T18:00:00.000Z"), ""), /IANA timezone/);
  assert.throws(() => calculatePanchangLunationResearch(new Date("2024-04-08T18:00:00.000Z"), "Not/AZone"), /time zone|timezone/i);
});
