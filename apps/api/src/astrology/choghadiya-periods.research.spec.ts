import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateChoghadiya } from "./choghadiya-periods.research";

test("calculates eight day and eight night Choghadiya intervals for weekday profile", () => {
  const result = calculateChoghadiya("2024-04-07T00:30:00.000Z", "2024-04-07T12:30:00.000Z", "2024-04-08T00:30:00.000Z", "Asia/Kolkata");
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.vara, "Sunday");
  assert.equal(result.intervals.length, 16);
  assert.deepEqual(result.intervals.slice(0, 8).map(x => x.name), ["Udveg","Char","Labh","Amrit","Kaal","Shubh","Rog","Udveg"]);
  assert.deepEqual(result.intervals.slice(8).map(x => x.name), ["Shubh","Amrit","Char","Rog","Kaal","Labh","Udveg","Shubh"]);
  assert.equal(result.intervals[0].startUtc, "2024-04-07T00:30:00.000Z");
  assert.equal(result.intervals[7].endUtc, "2024-04-07T12:30:00.000Z");
  assert.equal(result.intervals[15].endUtc, "2024-04-08T00:30:00.000Z");
  assert.equal(result.intervals[3].nameHi, "अमृत");
});

test("weekday is determined at local sunrise, including timezone date boundary", () => {
  const result = calculateChoghadiya("2024-04-07T18:30:00.000Z", "2024-04-08T00:30:00.000Z", "2024-04-08T12:30:00.000Z", "Asia/Kolkata");
  assert.equal(result.vara, "Monday");
  assert.equal(result.intervals[0].name, "Amrit");
});

test("rejects invalid event order, UTC strings and timezone", () => {
  assert.throws(() => calculateChoghadiya("bad", "2024-04-07T12:30:00.000Z", "2024-04-08T00:30:00.000Z", "Asia/Kolkata"), /canonical UTC/);
  assert.throws(() => calculateChoghadiya("2024-04-07T12:30:00.000Z", "2024-04-07T00:30:00.000Z", "2024-04-08T00:30:00.000Z", "Asia/Kolkata"), /sunrise < sunset/);
  assert.throws(() => calculateChoghadiya("2024-04-07T00:30:00.000Z", "2024-04-07T12:30:00.000Z", "2024-04-08T00:30:00.000Z", "Not/AZone"), /IANA timezone/);
});
