import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculatePanchangAtLocalSunrise } from "./panchang-sunrise";

test("calculates Jaipur tithi, boundaries, karana, yoga and nakshatra at local sunrise", () => {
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
  assert.ok(result.karanaAtSunrise);
  assert.ok(result.karanaAtSunrise.ordinal >= 1 && result.karanaAtSunrise.ordinal <= 60);
  assert.ok(result.yogaAtSunrise);
  assert.ok(result.yogaAtSunrise.ordinal >= 1 && result.yogaAtSunrise.ordinal <= 27);
  assert.ok(result.nakshatraAtSunrise);
  assert.ok(result.nakshatraAtSunrise.nakshatra.length > 0);
  assert.ok(result.nakshatraAtSunrise.pada >= 1 && result.nakshatraAtSunrise.pada <= 4);
  assert.ok(result.limitations.some((item) => item.includes("preliminary linearized Lahiri")));
});

test("returns explicit unavailable Panchang values when sunrise does not occur", () => {
  const result = calculatePanchangAtLocalSunrise({
    localDate: "2024-06-21",
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  });

  assert.equal(result.sunrise, null);
  assert.equal(result.tithiAtSunrise, null);
  assert.equal(result.tithiBoundaries, null);
  assert.equal(result.karanaAtSunrise, null);
  assert.equal(result.yogaAtSunrise, null);
  assert.equal(result.nakshatraAtSunrise, null);
  assert.equal(result.sunLongitudeDegrees, null);
  assert.equal(result.moonLongitudeDegrees, null);
  assert.equal(result.releaseStatus, "research_only");
});


test("keeps sunrise Panchang outputs internally consistent across timezones and hemispheres", () => {
  const fixtures = [
    {
      localDate: "2024-03-10",
      timeZone: "America/New_York",
      latitude: 40.7128,
      longitude: -74.006,
    },
    {
      localDate: "2024-12-21",
      timeZone: "Australia/Sydney",
      latitude: -33.8688,
      longitude: 151.2093,
    },
    {
      localDate: "2025-06-21",
      timeZone: "Asia/Kolkata",
      latitude: 26.9124,
      longitude: 75.7873,
    },
  ] as const;

  for (const fixture of fixtures) {
    const result = calculatePanchangAtLocalSunrise(fixture);
    assert.ok(result.sunrise, fixture.localDate);
    assert.equal(result.sunrise.localDate, fixture.localDate);
    assert.equal(result.sunrise.timeZone, fixture.timeZone);
    assert.ok(result.tithiAtSunrise, fixture.localDate);
    assert.ok(result.tithiBoundaries, fixture.localDate);
    assert.ok(result.karanaAtSunrise, fixture.localDate);
    assert.ok(result.yogaAtSunrise, fixture.localDate);
    assert.ok(result.nakshatraAtSunrise, fixture.localDate);

    const sunriseMs = new Date(result.sunrise.utcInstant).getTime();
    const startMs = new Date(result.tithiBoundaries.tithiStart.utcInstant).getTime();
    const endMs = new Date(result.tithiBoundaries.tithiEnd.utcInstant).getTime();
    assert.ok(startMs < sunriseMs, fixture.localDate);
    assert.ok(sunriseMs < endMs, fixture.localDate);
    assert.ok(result.tithiBoundaries.durationMinutes > 0, fixture.localDate);
    assert.ok(result.tithiBoundaries.durationMinutes < 48 * 60, fixture.localDate);
    assert.ok(result.karanaAtSunrise.ordinal >= 1 && result.karanaAtSunrise.ordinal <= 60);
    assert.ok(result.yogaAtSunrise.ordinal >= 1 && result.yogaAtSunrise.ordinal <= 27);
    assert.ok(result.nakshatraAtSunrise.pada >= 1 && result.nakshatraAtSunrise.pada <= 4);
  }
});
