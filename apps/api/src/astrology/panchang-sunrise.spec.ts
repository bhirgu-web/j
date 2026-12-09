import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculatePanchangAtLocalSunrise } from "./panchang-sunrise";

test("calculates Jaipur tithi, paksha and transition instants at local sunrise", () => {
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
    { paksha: "Krishna", number: 15, name: "Amavasya" },
  );
  assert.ok(result.tithiBoundaries);
  assert.ok(new Date(result.tithiBoundaries.tithiStart.utcInstant) < new Date(result.sunrise.utcInstant));
  assert.ok(new Date(result.tithiBoundaries.tithiEnd.utcInstant) > new Date(result.sunrise.utcInstant));
  assert.ok(result.limitations.some((item) => item.includes("numerically bracketed")));
});

test("returns explicit unavailable tithi and boundaries when sunrise does not occur", () => {
  const result = calculatePanchangAtLocalSunrise({
    localDate: "2024-06-21",
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  });

  assert.equal(result.sunrise, null);
  assert.equal(result.tithiAtSunrise, null);
  assert.equal(result.tithiBoundaries, null);
  assert.equal(result.sunLongitudeDegrees, null);
  assert.equal(result.moonLongitudeDegrees, null);
  assert.equal(result.releaseStatus, "research_only");
});
