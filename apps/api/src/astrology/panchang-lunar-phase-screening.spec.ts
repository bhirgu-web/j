import { strict as assert } from "node:assert";
import { test } from "node:test";
import { screenHistoricalNewMoons } from "./panchang-lunar-phase-screening";

test("historical new moon screening reports all five events without release certification", () => {
  const results = screenHistoricalNewMoons();
  assert.equal(results.length, 5);
  assert.equal(new Set(results.map(result => result.eventId)).size, 5);
  for (const result of results) {
    assert.ok(Number.isFinite(result.deltaSeconds));
    assert.ok(Math.abs(result.deltaSeconds) < 7200);
    assert.equal(result.releaseStatus, "research_only");
  }
});
