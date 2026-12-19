import { strict as assert } from "node:assert";
import { test } from "node:test";
import { screenHistoricalLunarMonthSequence } from "./panchang-lunar-month-end-to-end-screening";

test("historical roots form a validated four-lunation research sequence", () => {
  const result = screenHistoricalLunarMonthSequence();
  assert.equal(result.releaseStatus, "research_only");
  assert.deepEqual(result.eventRootCounts, { newMoons: 5, solarIngresses: 5 });
  assert.equal(result.intervals.length, 4);
  assert.deepEqual(result.intervals.map(interval => interval.kind), [
    "regular", "kshaya_candidate", "regular", "regular",
  ]);
  assert.deepEqual(result.intervals.map(interval => interval.solarIngressCount), [1, 2, 1, 1]);
  assert.ok(result.rootScreening.newMoons.every(root => Number.isFinite(root.deltaSeconds)));
  assert.ok(result.rootScreening.solarIngresses.every(root => Number.isFinite(root.deltaSeconds)));
});
