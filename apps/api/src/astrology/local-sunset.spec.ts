import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLocalSunset } from "./local-sunset";

test("calculates local Jaipur sunset with UTC provenance and local wall time", () => {
  const result = calculateLocalSunset({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata",
    latitude: 26.9124, longitude: 75.7873,
  });
  assert.ok(result);
  assert.equal(result.localDate, "2024-04-08");
  assert.equal(new Date(result.utcInstant).toISOString(), result.utcInstant);
  assert.match(result.localTime, /^18:/);
  assert.equal(result.algorithm, "astronomy-engine-search-sunset-v1");
});

test("uses IANA timezone rules for a daylight-saving local sunset", () => {
  const result = calculateLocalSunset({
    localDate: "2024-03-10", timeZone: "America/New_York",
    latitude: 40.7128, longitude: -74.006,
  });
  assert.ok(result);
  assert.match(result.localTime, /^18:/);
});

test("returns null when no sunset occurs on a polar-day date", () => {
  assert.equal(calculateLocalSunset({
    localDate: "2024-06-21", timeZone: "Europe/Oslo",
    latitude: 69.6492, longitude: 18.9553,
  }), null);
});

test("rejects invalid civil dates and coordinates", () => {
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-02-30", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
  }), /calendar date/);
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 91, longitude: 75.7,
  }), /Latitude/);
});


test("rejects malformed local dates, missing input and invalid timezone identifiers", () => {
  assert.throws(() => calculateLocalSunset(null as never), /Sunset input is required/);
  assert.throws(() => calculateLocalSunset({
    localDate: "" as any, timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
  }), /localDate must use YYYY-MM-DD/);
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-04-08", timeZone: "Not/AZone", latitude: 26.9, longitude: 75.7,
  }));
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-04-08", timeZone: "   " as any, latitude: 26.9, longitude: 75.7,
  }));
});

test("rejects invalid longitude and observer elevation parameters", () => {
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 181,
  }), /Longitude/);
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
    elevationMeters: 10001,
  }), /Elevation/);
  assert.throws(() => calculateLocalSunset({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
    heightAboveGroundMeters: -1,
  }), /Invalid observer height/);
});

test("returns null when no sunset occurs on a polar-night date", () => {
  assert.equal(calculateLocalSunset({
    localDate: "2024-12-21", timeZone: "Europe/Oslo",
    latitude: 69.6492, longitude: 18.9553,
  }), null);
});
