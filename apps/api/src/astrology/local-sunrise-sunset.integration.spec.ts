import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLocalSunrise } from "./local-sunrise";
import { calculateLocalSunset } from "./local-sunset";

test("local sunrise and sunset form an ordered same-date daylight interval", () => {
  const input = {
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  };
  const sunrise = calculateLocalSunrise(input);
  const sunset = calculateLocalSunset(input);

  assert.ok(sunrise);
  assert.ok(sunset);
  assert.equal(sunrise.localDate, input.localDate);
  assert.equal(sunset.localDate, input.localDate);
  assert.equal(sunrise.timeZone, input.timeZone);
  assert.equal(sunset.timeZone, input.timeZone);
  assert.ok(Date.parse(sunrise.utcInstant) < Date.parse(sunset.utcInstant));
  assert.equal(new Date(sunrise.utcInstant).toISOString(), sunrise.utcInstant);
  assert.equal(new Date(sunset.utcInstant).toISOString(), sunset.utcInstant);
});

test("sunrise and sunset remain ordered across a DST transition", () => {
  const input = {
    localDate: "2024-03-10",
    timeZone: "America/New_York",
    latitude: 40.7128,
    longitude: -74.006,
  };
  const sunrise = calculateLocalSunrise(input);
  const sunset = calculateLocalSunset(input);

  assert.ok(sunrise);
  assert.ok(sunset);
  assert.match(sunrise.localTime, /^07:/);
  assert.match(sunset.localTime, /^18:/);
  assert.ok(Date.parse(sunrise.utcInstant) < Date.parse(sunset.utcInstant));
});

test("both solar event resolvers return null for polar day and polar night fixtures", () => {
  const location = {
    timeZone: "Europe/Oslo",
    latitude: 69.6492,
    longitude: 18.9553,
  };
  for (const localDate of ["2024-06-21", "2024-12-21"]) {
    assert.equal(calculateLocalSunrise({ ...location, localDate }), null);
    assert.equal(calculateLocalSunset({ ...location, localDate }), null);
  }
});
