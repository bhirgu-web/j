import { strict as assert } from "node:assert";
import { test } from "node:test";
import { findNextSiderealSolarIngress, screenHistoricalSolarIngresses } from "./panchang-solar-ingress-screening";

test("solar ingress finder returns a canonical root and next zodiac sign", () => {
  const result = findNextSiderealSolarIngress(new Date("1983-01-12T00:00:00.000Z"));
  assert.equal(result.enteredRashiIndex, 9);
  assert.match(result.utcInstant, /^1983-01-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(Math.abs(Date.parse(result.utcInstant) - Date.parse("1983-01-14T08:51:00Z")) < 3 * 86400000);
});

test("historical ingress screening covers all five roots without release certification", () => {
  const results = screenHistoricalSolarIngresses();
  assert.equal(results.length, 5);
  for (const result of results) {
    assert.ok(Number.isFinite(result.deltaSeconds));
    assert.equal(result.releaseStatus, "research_only");
    assert.ok(result.calculatedEnteredRashiIndex >= 0 && result.calculatedEnteredRashiIndex <= 11);
  }
});
