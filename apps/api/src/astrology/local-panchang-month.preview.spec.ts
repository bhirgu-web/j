import assert from "node:assert/strict";
import test from "node:test";
import { calculateLocalPanchangMonthPreview } from "./local-panchang-month.preview";

test("returns every Gregorian date in a leap-year February without inventing sunrise data", () => {
  const result = calculateLocalPanchangMonthPreview({
    year: 2024,
    month: 2,
    timeZone: "UTC",
    latitude: 89,
    longitude: 0,
  });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.days.length, 29);
  assert.equal(result.days[0].localDate, "2024-02-01");
  assert.equal(result.days[28].localDate, "2024-02-29");
  assert.ok(result.days.every((day) => day.sunrise === null && day.tithi === null && day.tithiBoundaries === null && day.karanaBoundaries === null && day.yogaBoundaries === null && day.nakshatraBoundaries === null));
});

test("validates year, month, timezone and coordinates", () => {
  const base = { year: 2026, month: 12, timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.8 };
  assert.throws(() => calculateLocalPanchangMonthPreview({ ...base, year: 1800 }), /1900 through 2100/);
  assert.throws(() => calculateLocalPanchangMonthPreview({ ...base, month: 13 }), /month/);
  assert.throws(() => calculateLocalPanchangMonthPreview({ ...base, timeZone: "Not/AZone" }), /time zone|timezone/i);
  assert.throws(() => calculateLocalPanchangMonthPreview({ ...base, latitude: 91 }), /latitude/);
  assert.throws(() => calculateLocalPanchangMonthPreview({ ...base, longitude: 181 }), /longitude/);
});


test("retains the observer elevation used by the monthly sunrise calculations", () => {
  const result = calculateLocalPanchangMonthPreview({
    year: 2024,
    month: 4,
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    elevationMeters: 430,
  });
  assert.equal(result.elevationMeters, 430);
  assert.equal(result.days.length, 30);
  assert.ok(result.days.every((day) => day.sunrise === null || day.sunrise.algorithm === "astronomy-engine-search-rise-set-v1"));
  for (const day of result.days) {
    if (!day.sunrise) continue;
    const snapshot = Date.parse(day.sunrise.utcInstant);
    const ranges = [
      [day.tithiBoundaries?.tithiStart.utcInstant, day.tithiBoundaries?.tithiEnd.utcInstant],
      [day.karanaBoundaries?.karanaStart.utcInstant, day.karanaBoundaries?.karanaEnd.utcInstant],
      [day.yogaBoundaries?.yogaStart.utcInstant, day.yogaBoundaries?.yogaEnd.utcInstant],
      [day.nakshatraBoundaries?.nakshatraStart.utcInstant, day.nakshatraBoundaries?.nakshatraEnd.utcInstant],
    ];
    for (const [start, end] of ranges) {
      assert.ok(start && end, `missing limb boundary for ${day.localDate}`);
      assert.ok(Date.parse(start) <= snapshot, `limb start follows sunrise for ${day.localDate}`);
      assert.ok(snapshot < Date.parse(end), `limb end does not follow sunrise for ${day.localDate}`);
    }
  }
});
