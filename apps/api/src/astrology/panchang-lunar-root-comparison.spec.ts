import { strict as assert } from "node:assert";
import { test } from "node:test";
import { compareLunarMonthRoot, type RootComparisonInput } from "./panchang-lunar-root-comparison";

const base: RootComparisonInput = {
  eventId: "synthetic",
  publishedUtc: "1983-01-14T08:51:00Z",
  independentUtc: "1983-01-14T08:51:45Z",
  publishedPrecision: "one_minute",
  reference: { ephemeris: "synthetic test only", version: "test-v1", timeScale: "UTC", convention: "synthetic" },
};

test("screening uses signed differences and never certifies release", () => {
  const result = compareLunarMonthRoot(base);
  assert.equal(result.deltaSeconds, 45);
  assert.equal(result.withinPublishedUnit, true);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(compareLunarMonthRoot({ ...base, independentUtc: "1983-01-14T08:50:00Z" }).deltaSeconds, -60);
  assert.equal(compareLunarMonthRoot({ ...base, independentUtc: "1983-01-14T08:52:01Z" }).withinPublishedUnit, false);
});

test("second precision uses a separate threshold", () => {
  assert.equal(compareLunarMonthRoot({ ...base, publishedPrecision: "one_second" }).withinPublishedUnit, false);
  assert.equal(compareLunarMonthRoot({ ...base, publishedPrecision: "one_second", independentUtc: base.publishedUtc }).withinPublishedUnit, true);
});

test("rejects invalid dates and missing reference provenance", () => {
  assert.throws(() => compareLunarMonthRoot({ ...base, independentUtc: "1983-02-30T00:00:00Z" }));
  assert.throws(() => compareLunarMonthRoot({ ...base, independentUtc: "1983-01-14T08:51:00+00:00" }));
  assert.throws(() => compareLunarMonthRoot({ ...base, reference: { ...base.reference, version: "" } }));
});
