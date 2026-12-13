import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateDaytimeMuhurtaIntervals } from "./daytime-muhurta-intervals.research";

test("calculates Sunday daytime Rahu Kaal, Yamaganda and Gulika from eight daylight segments", () => {
  const result = calculateDaytimeMuhurtaIntervals(
    "2024-04-07T00:30:00.000Z",
    "2024-04-07T12:30:00.000Z",
    "Asia/Kolkata",
  );
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.vara, "Sunday");
  assert.deepEqual(result.intervals.map(({ kind, segment }) => [kind, segment]), [
    ["rahu_kaal", 8],
    ["yamaganda", 5],
    ["gulika", 7],
  ]);
  assert.equal(result.intervals[0].startLocal, "16:30:00");
  assert.equal(result.intervals[0].endLocal, "18:00:00");
  assert.equal(result.intervals[1].startLocal, "12:00:00");
  assert.equal(result.intervals[2].startLocal, "15:00:00");
});

test("resolves weekday at sunrise in the requested timezone, not the UTC date", () => {
  const result = calculateDaytimeMuhurtaIntervals(
    "2024-04-07T18:30:00.000Z",
    "2024-04-08T06:30:00.000Z",
    "Asia/Kolkata",
  );
  assert.equal(result.vara, "Monday");
  assert.deepEqual(result.intervals.map((item) => item.segment), [2, 4, 6]);
});

test("rejects invalid instants, timezone and non-positive daylight duration", () => {
  assert.throws(() => calculateDaytimeMuhurtaIntervals("not-a-date", "2024-04-07T12:30:00.000Z", "Asia/Kolkata"), /canonical UTC/);
  assert.throws(() => calculateDaytimeMuhurtaIntervals("2024-04-07T12:30:00.000Z", "2024-04-07T00:30:00.000Z", "Asia/Kolkata"), /Sunset must follow sunrise/);
  assert.throws(() => calculateDaytimeMuhurtaIntervals("2024-04-07T00:30:00.000Z", "2024-04-07T12:30:00.000Z", "Not/AZone"), /IANA timezone/);
});


test("rejects impossible calendar dates in UTC sunrise boundaries", () => {
  assert.throws(() => calculateDaytimeMuhurtaIntervals(
    "2026-02-30T06:00:00Z",
    "2026-02-30T18:00:00Z",
    "Asia/Kolkata",
  ), /real calendar date/);
});
