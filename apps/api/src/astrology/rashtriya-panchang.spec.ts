import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  calculateRashtriyaPanchangAtCentralStation,
  RASHTRIYA_PANCHANG_PROFILE,
} from "./rashtriya-panchang";

test("Rashtriya Panchang profile pins the published central station and IST", () => {
  assert.equal(RASHTRIYA_PANCHANG_PROFILE.id, "rashtriya-panchang-central-station-v1");
  assert.equal(RASHTRIYA_PANCHANG_PROFILE.latitude, 23 + 11 / 60);
  assert.equal(RASHTRIYA_PANCHANG_PROFILE.longitude, 82.5);
  assert.equal(RASHTRIYA_PANCHANG_PROFILE.timeZone, "Asia/Kolkata");
  assert.equal(RASHTRIYA_PANCHANG_PROFILE.sunriseAssignment, "central_station_sunrise");
});

test("central-station daily preview is distinct from a customer local-sunrise calculation", () => {
  const result = calculateRashtriyaPanchangAtCentralStation("2026-12-11");

  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.localDate, "2026-12-11");
  assert.equal(result.calculation.localDate, "2026-12-11");
  assert.equal(result.calculation.timeZone, "Asia/Kolkata");
  assert.ok(result.calculation.sunrise);
  assert.ok(result.calculation.tithiAtSunrise);
  assert.ok(result.calculation.tithiBoundaries);
  assert.ok(result.calculation.karanaAtSunrise);
  assert.ok(result.calculation.yogaAtSunrise);
  assert.ok(result.calculation.nakshatraAtSunrise);

  const sunrise = Date.parse(result.calculation.sunrise!.utcInstant);
  const start = Date.parse(result.calculation.tithiBoundaries!.tithiStart.utcInstant);
  const end = Date.parse(result.calculation.tithiBoundaries!.tithiEnd.utcInstant);
  assert.ok(start < sunrise && sunrise < end);
  assert.ok(result.limitations.some((item) => item.includes("central-station sunrise")));
  assert.ok(result.limitations.some((item) => item.includes("annual-edition")));
});

test("central-station preview rejects impossible civil dates", () => {
  assert.throws(
    () => calculateRashtriyaPanchangAtCentralStation("2026-02-30"),
    /valid calendar date/,
  );
});
