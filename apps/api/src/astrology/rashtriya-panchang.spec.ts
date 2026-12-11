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

/**
 * Independent annual-edition fixture:
 * IMD Positional Astronomy Centre, Rashtriya Panchang 1948 Saka (2026–27),
 * daily page for 11 December 2026:
 * https://packolkata.imd.gov.in/panchang/en
 *
 * IMD publishes times rounded to the nearest minute. Sunrise therefore uses
 * a 3-minute cross-engine envelope; the five limbs are exact classifications.
 */
test("matches the IMD Rashtriya Panchang daily fixture for 11 December 2026", () => {
  const result = calculateRashtriyaPanchangAtCentralStation("2026-12-11");
  const calculation = result.calculation;

  assert.equal(result.profile.id, "rashtriya-panchang-central-station-v1");
  assert.equal(calculation.tithiAtSunrise?.paksha, "Shukla");
  assert.equal(calculation.tithiAtSunrise?.name, "Dvitiya");
  assert.equal(calculation.nakshatraAtSunrise?.nakshatra, "Purva Ashadha");
  assert.equal(calculation.yogaAtSunrise?.name, "Ganda");
  assert.equal(calculation.karanaAtSunrise?.name, "Kaulava");

  assert.ok(calculation.sunrise);
  const officialSunriseMs = Date.parse("2026-12-11T01:01:00.000Z");
  const calculatedSunriseMs = Date.parse(calculation.sunrise.utcInstant);
  assert.ok(
    Math.abs(calculatedSunriseMs - officialSunriseMs) <= 3 * 60_000,
    `sunrise differs from IMD published 06:31 IST: ${calculation.sunrise.utcInstant}`,
  );
});

/**
 * Independent annual-edition fixture:
 * IMD Positional Astronomy Centre, Rashtriya Panchang 1948 Saka (2026–27),
 * daily astronomical information for 12 December 2026:
 * https://packolkata.imd.gov.in/page.php?q=65
 *
 * This fixture checks the five sunrise classifications. The source page's
 * published end-times are intentionally not asserted here because the
 * current preview contract does not expose every limb boundary independently.
 */
test("matches the IMD Rashtriya Panchang daily fixture for 12 December 2026", () => {
  const result = calculateRashtriyaPanchangAtCentralStation("2026-12-12");
  const calculation = result.calculation;

  assert.equal(result.profile.id, "rashtriya-panchang-central-station-v1");
  assert.equal(calculation.tithiAtSunrise?.paksha, "Shukla");
  assert.equal(calculation.tithiAtSunrise?.name, "Tritiya");
  assert.equal(calculation.nakshatraAtSunrise?.nakshatra, "Uttara Ashadha");
  assert.equal(calculation.yogaAtSunrise?.name, "Vriddhi");
  // IMD abbreviates this Karana as "Gara"; the engine uses the full name "Garaja".
  assert.equal(calculation.karanaAtSunrise?.name, "Garaja");
});
