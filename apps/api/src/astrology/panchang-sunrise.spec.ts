import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculatePanchangAtLocalSunrise } from "./panchang-sunrise";

test("calculates Jaipur tithi and paksha at local sunrise", () => {
  const result = calculatePanchangAtLocalSunrise({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  });

  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.localDate, "2024-04-08");
  assert.ok(result.sunrise);
  assert.match(result.sunrise.localTime, /^06:/);
  assert.ok(Number.isFinite(result.sunLongitudeDegrees));
  assert.ok(Number.isFinite(result.moonLongitudeDegrees));
  assert.deepEqual(
    {
      paksha: result.tithiAtSunrise?.paksha,
      number: result.tithiAtSunrise?.number,
      name: result.tithiAtSunrise?.name,
    },
    { paksha: "Krishna", number: 14, name: "Chaturdashi" },
  );
  assert.ok(result.limitations.some((item) => item.includes("independent ephemeris")));
});

test("returns an explicit unavailable tithi when sunrise does not occur", () => {
  const result = calculatePanchangAtLocalSunrise({
    localDate: "2024-06-21",
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  });

  assert.equal(result.sunrise, null);
  assert.equal(result.tithiAtSunrise, null);
  assert.equal(result.sunLongitudeDegrees, null);
  assert.equal(result.moonLongitudeDegrees, null);
  assert.equal(result.releaseStatus, "research_only");
});
