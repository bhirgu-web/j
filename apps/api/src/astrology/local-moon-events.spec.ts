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
    assert.match(event.localTime, /^\\d{2}:\\d{2}:\\d{2}$/);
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
    if (event) assert.match(event.localTime, /^\\d{2}:\\d{2}:\\d{2}$/);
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
