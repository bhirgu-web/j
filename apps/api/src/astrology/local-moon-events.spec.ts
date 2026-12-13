import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLocalMoonEvents } from "./local-moon-events";

test("returns Moon rise and set as UTC instants and local wall times", () => {
  const result = calculateLocalMoonEvents({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata",
    latitude: 26.9124, longitude: 75.7873,
  });
  assert.equal(result.localDate, "2024-04-08");
  assert.equal(result.timeZone, "Asia/Kolkata");
  assert.equal(result.algorithm, "astronomy-engine-search-moon-rise-set-v1");
  for (const event of [result.moonrise, result.moonset]) {
    if (!event) continue;
    assert.equal(new Date(event.utcInstant).toISOString(), event.utcInstant);
    assert.match(event.localTime, /^\d{2}:\d{2}:\d{2}$/);
  }
  assert.ok(result.moonrise || result.moonset);
});

test("uses IANA timezone wall time across daylight-saving changes", () => {
  const result = calculateLocalMoonEvents({
    localDate: "2024-03-10", timeZone: "America/New_York",
    latitude: 40.7128, longitude: -74.006,
  });
  assert.ok(result.moonrise || result.moonset);
  for (const event of [result.moonrise, result.moonset]) {
    if (event) assert.match(event.localTime, /^\d{2}:\d{2}:\d{2}$/);
  }
});

test("returns no event for invalid local midnight dates and coordinates", () => {
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2024-02-30", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
  }), /calendar date/);
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 91, longitude: 75.7,
  }), /Latitude/);
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2024-04-08", timeZone: "Not/AZone", latitude: 26.9, longitude: 75.7,
  }));
});


test("rejects missing input, malformed civil dates and blank timezone identifiers", () => {
  assert.throws(() => calculateLocalMoonEvents(null as never), /Moon event input is required/);
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "" as any, timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
  }), /localDate must use YYYY-MM-DD/);
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2024-04-08", timeZone: "   " as any, latitude: 26.9, longitude: 75.7,
  }));
});

test("rejects out-of-range longitude and elevation", () => {
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: -181,
  }), /Longitude/);
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2024-04-08", timeZone: "Asia/Kolkata", latitude: 26.9, longitude: 75.7,
    elevationMeters: 10001,
  }), /Elevation/);
});

test("rejects nonexistent and ambiguous local midnights instead of guessing an offset", () => {
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2018-11-04", timeZone: "America/Sao_Paulo",
    latitude: -23.5505, longitude: -46.6333,
  }), /Local midnight does not exist/);
  assert.throws(() => calculateLocalMoonEvents({
    localDate: "2020-11-01", timeZone: "America/Havana",
    latitude: 23.1136, longitude: -82.3666,
  }), /Local midnight is ambiguous/);
});

test("any returned Moon crossing belongs to the requested local civil date", () => {
  const input = {
    localDate: "2024-04-08", timeZone: "Asia/Kolkata",
    latitude: 26.9124, longitude: 75.7873,
  };
  const result = calculateLocalMoonEvents(input);
  for (const event of [result.moonrise, result.moonset]) {
    if (!event) continue;
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: input.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date(event.utcInstant));
    assert.equal(parts, input.localDate);
  }
});
