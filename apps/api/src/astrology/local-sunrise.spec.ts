import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLocalSunrise, calculateLocalSunset } from "./local-sunrise";

test("calculates a local Jaipur sunrise and returns UTC plus local wall time", () => {
  const result = calculateLocalSunrise({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  });
  assert.ok(result);
  assert.equal(result.localDate, "2024-04-08");
  assert.equal(result.timeZone, "Asia/Kolkata");
  // Independent NOAA Meeus sunrise-equation reference for these coordinates:
  // approximately 06:10 IST (00:40 UTC); allow 2 minutes for equation/model differences.
  const expectedUtcMs = Date.parse("2024-04-08T00:40:00.000Z");
  assert.ok(
    Math.abs(Date.parse(result.utcInstant) - expectedUtcMs) <= 2 * 60_000,
    `sunrise ${result.utcInstant} should be within 2 minutes of the NOAA reference`,
  );
  assert.match(result.localTime, /^06:/);
  assert.equal(result.algorithm, "astronomy-engine-search-rise-set-v1");
  assert.equal(result.convention, "apparent_sun_upper_limb_with_standard_refraction");
});

test("uses IANA timezone rules across a daylight-saving transition", () => {
  const result = calculateLocalSunrise({
    localDate: "2024-03-10",
    timeZone: "America/New_York",
    latitude: 40.7128,
    longitude: -74.006,
  });
  assert.ok(result);
  assert.equal(result.localDate, "2024-03-10");
  assert.match(result.localTime, /^07:/);
  assert.equal(new Date(result.utcInstant).toISOString(), result.utcInstant);
});

test("returns null when the Sun does not rise on the requested polar-day date", () => {
  const result = calculateLocalSunrise({
    localDate: "2024-06-21",
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  });
  assert.equal(result, null);
});

test("rejects invalid dates, coordinates, elevations and IANA timezones", () => {
  assert.throws(() => calculateLocalSunrise({
    localDate: "2024-02-30", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
  }), /calendar date/);
  assert.throws(() => calculateLocalSunrise({
    localDate: "2024-04-08", timeZone: "Not/AZone", latitude: 26.9, longitude: 75.7,
  }));
  assert.throws(() => calculateLocalSunrise({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 91, longitude: 75.7,
  }), /Latitude/);
  assert.throws(() => calculateLocalSunrise({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
    elevationMeters: 20000,
  }), /Elevation/);
  assert.throws(() => calculateLocalSunrise({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
    heightAboveGroundMeters: -1,
  }), /Height above ground/);
  assert.throws(() => calculateLocalSunrise({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
    elevationMeters: 0, heightAboveGroundMeters: 1500,
  }), /local ground below -500 metres/);
});


test("returns null when the Sun does not rise on a polar-night date", () => {
  const result = calculateLocalSunrise({
    localDate: "2024-12-21",
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  });
  assert.equal(result, null);
});

test("accounts for observer elevation when calculating sunrise", () => {
  const seaLevel = calculateLocalSunrise({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    elevationMeters: 0,
  });
  const elevated = calculateLocalSunrise({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    elevationMeters: 1500,
    heightAboveGroundMeters: 1500,
  });
  assert.ok(seaLevel);
  assert.ok(elevated);
  assert.ok(
    Date.parse(elevated.utcInstant) < Date.parse(seaLevel.utcInstant),
    "higher elevation should expose the Sun earlier",
  );
});

test("rejects a nonexistent local midnight during a DST spring-forward transition", () => {
  assert.throws(() => calculateLocalSunrise({
    localDate: "2018-11-04",
    timeZone: "America/Sao_Paulo",
    latitude: -23.5505,
    longitude: -46.6333,
  }), /Local midnight does not exist/);
});

test("rejects an ambiguous local midnight during a DST fall-back transition", () => {
  assert.throws(() => calculateLocalSunrise({
    localDate: "2020-11-01",
    timeZone: "America/Havana",
    latitude: 23.1136,
    longitude: -82.3666,
  }), /Local midnight is ambiguous/);
});


test("calculates Jaipur apparent sunset and preserves local date and timezone", () => {
  const result = calculateLocalSunset({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  });
  assert.ok(result);
  assert.equal(result.localDate, "2024-04-08");
  assert.equal(result.timeZone, "Asia/Kolkata");
  assert.match(result.localTime, /^18:/);
  assert.equal(result.algorithm, "astronomy-engine-search-rise-set-v1");
  assert.equal(result.convention, "apparent_sun_upper_limb_with_standard_refraction");
  // Independent Swiss Ephemeris Moshier reference is 13:17:37.927 UTC (Swiss Ephemeris 2.10.03 Moshier).
  const expectedUtcMs = Date.parse("2024-04-08T13:17:37.927Z");
  assert.ok(
    Math.abs(Date.parse(result.utcInstant) - expectedUtcMs) <= 3 * 60_000,
    `sunset ${result.utcInstant} should be within 3 minutes of the independent reference`,
  );
});

test("returns null when no sunset occurs during polar day or polar night", () => {
  assert.equal(calculateLocalSunset({
    localDate: "2024-06-21",
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  }), null);
  assert.equal(calculateLocalSunset({
    localDate: "2024-12-21",
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  }), null);
});

test("rejects invalid sunset input using the shared solar-event validation", () => {
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-02-30",
    timeZone: "Asia/Kolkata",
    latitude: 26.9,
    longitude: 75.7,
  }), /calendar date/);
});


test("matches independent Swiss Ephemeris sunset references across DST and hemispheres", () => {
  // Independent Swiss Ephemeris 2.10.03 Moshier rise_trans references.
  // Allow 3 minutes for cross-engine apparent-horizon/refraction differences.
  const fixtures = [
    {
      localDate: "2024-03-10",
      timeZone: "America/New_York",
      latitude: 40.7128,
      longitude: -74.006,
      sunsetUtc: "2024-03-10T22:57:54.105Z",
    },
    {
      localDate: "2024-12-21",
      timeZone: "Australia/Sydney",
      latitude: -33.8688,
      longitude: 151.2093,
      sunsetUtc: "2024-12-21T09:05:37.226Z",
    },
    {
      localDate: "2025-03-14",
      timeZone: "Asia/Kolkata",
      latitude: 23.1765,
      longitude: 75.7885,
      sunsetUtc: "2025-03-14T13:05:34.521Z",
    },
  ] as const;

  for (const fixture of fixtures) {
    const result = calculateLocalSunset(fixture);
    assert.ok(result, fixture.localDate);
    assert.equal(result.localDate, fixture.localDate);
    assert.equal(result.timeZone, fixture.timeZone);
    const expectedMs = Date.parse(fixture.sunsetUtc);
    const actualMs = Date.parse(result.utcInstant);
    assert.ok(
      Math.abs(actualMs - expectedMs) <= 3 * 60_000,
      `sunset mismatch for ${fixture.localDate}: ${result.utcInstant}`,
    );
  }
});


test("matches independent Swiss Ephemeris sunrise references across Rajasthan and all seasons", () => {
  // Independent Swiss Ephemeris 2.10.03 Moshier rise_trans references.
  // Reference search begins at local midnight (Asia/Kolkata), not UTC midnight.
  // Coordinates are fixed calculation fixtures, not a claim of address-level GPS accuracy.
  // Allow 3 minutes for cross-engine apparent-horizon/refraction differences.
  const fixtures = [
    { place: "Jaipur", localDate: "2026-03-20", latitude: 26.9124, longitude: 75.7873, expectedUtc: "2026-03-20T01:01:10.797Z" },
    { place: "Jaipur", localDate: "2026-06-21", latitude: 26.9124, longitude: 75.7873, expectedUtc: "2026-06-21T00:03:35.599Z" },
    { place: "Jaipur", localDate: "2026-09-22", latitude: 26.9124, longitude: 75.7873, expectedUtc: "2026-09-22T00:45:16.900Z" },
    { place: "Jaipur", localDate: "2026-12-21", latitude: 26.9124, longitude: 75.7873, expectedUtc: "2026-12-21T01:41:24.096Z" },
    { place: "Jaisalmer", localDate: "2026-03-20", latitude: 26.9157, longitude: 70.9083, expectedUtc: "2026-03-20T01:20:40.864Z" },
    { place: "Jaisalmer", localDate: "2026-06-21", latitude: 26.9157, longitude: 70.9083, expectedUtc: "2026-06-21T00:23:06.280Z" },
    { place: "Jaisalmer", localDate: "2026-09-22", latitude: 26.9157, longitude: 70.9083, expectedUtc: "2026-09-22T01:04:48.201Z" },
    { place: "Jaisalmer", localDate: "2026-12-21", latitude: 26.9157, longitude: 70.9083, expectedUtc: "2026-12-21T02:00:55.905Z" },
    { place: "Dholpur", localDate: "2026-03-20", latitude: 26.7025, longitude: 77.8934, expectedUtc: "2026-03-20T00:52:45.875Z" },
    { place: "Dholpur", localDate: "2026-06-21", latitude: 26.7025, longitude: 77.8934, expectedUtc: "2026-06-20T23:55:38.738Z" },
    { place: "Dholpur", localDate: "2026-09-22", latitude: 26.7025, longitude: 77.8934, expectedUtc: "2026-09-22T00:36:52.113Z" },
    { place: "Dholpur", localDate: "2026-12-21", latitude: 26.7025, longitude: 77.8934, expectedUtc: "2026-12-21T01:32:30.918Z" },
    { place: "Banswara", localDate: "2026-03-20", latitude: 23.5461, longitude: 74.4349, expectedUtc: "2026-03-20T01:06:37.313Z" },
    { place: "Banswara", localDate: "2026-06-21", latitude: 23.5461, longitude: 74.4349, expectedUtc: "2026-06-21T00:16:26.188Z" },
    { place: "Banswara", localDate: "2026-09-22", latitude: 23.5461, longitude: 74.4349, expectedUtc: "2026-09-22T00:50:54.122Z" },
    { place: "Banswara", localDate: "2026-12-21", latitude: 23.5461, longitude: 74.4349, expectedUtc: "2026-12-21T01:39:39.526Z" },
    { place: "Sri Ganganagar", localDate: "2026-03-20", latitude: 29.9038, longitude: 73.8772, expectedUtc: "2026-03-20T01:08:46.146Z" },
    { place: "Sri Ganganagar", localDate: "2026-06-21", latitude: 29.9038, longitude: 73.8772, expectedUtc: "2026-06-21T00:04:10.957Z" },
    { place: "Sri Ganganagar", localDate: "2026-09-22", latitude: 29.9038, longitude: 73.8772, expectedUtc: "2026-09-22T00:52:43.016Z" },
    { place: "Sri Ganganagar", localDate: "2026-12-21", latitude: 29.9038, longitude: 73.8772, expectedUtc: "2026-12-21T01:55:47.923Z" },
  ] as const;

  for (const fixture of fixtures) {
    const result = calculateLocalSunrise({
      localDate: fixture.localDate,
      timeZone: "Asia/Kolkata",
      latitude: fixture.latitude,
      longitude: fixture.longitude,
    });
    assert.ok(result, `${fixture.place} sunrise missing on ${fixture.localDate}`);
    assert.equal(result.localDate, fixture.localDate);
    assert.equal(result.timeZone, "Asia/Kolkata");
    const expectedMs = Date.parse(fixture.expectedUtc);
    const actualMs = Date.parse(result.utcInstant);
    assert.ok(
      Math.abs(actualMs - expectedMs) <= 3 * 60_000,
      `${fixture.place} sunrise mismatch on ${fixture.localDate}: ${result.utcInstant} vs ${fixture.expectedUtc}`,
    );
  }
});
