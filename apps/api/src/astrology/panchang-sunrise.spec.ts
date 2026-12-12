import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculatePanchangAtLocalSunrise } from "./panchang-sunrise";
import { classifyVara } from "./panchang-classifiers";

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
  assert.deepEqual(result.varaAtSunrise, { ordinal: 2, name: "Somavara", nameHi: "सोमवार" });
  assert.match(result.sunrise.localTime, /^06:/);\n  assert.ok(result.sunset);\n  assert.match(result.sunset.localTime, /^18:/);\n  assert.ok(result.nextSunrise);\n  assert.equal(result.nextSunrise.localDate, "2024-04-09");\n  assert.ok(result.daylightDurationMinutes && result.daylightDurationMinutes > 11 * 60);\n  assert.ok(result.daylightDurationMinutes < 13 * 60);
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

  assert.equal(result.sunrise, null);\n  assert.equal(result.sunset, null);\n  assert.equal(result.nextSunrise, null);\n  assert.equal(result.daylightDurationMinutes, null);
  assert.equal(result.varaAtSunrise, null);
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
    assert.ok(result.sunrise, fixture.localDate);\n    assert.ok(result.sunset, fixture.localDate);\n    assert.ok(result.nextSunrise, fixture.localDate);\n    assert.equal(result.nextSunrise.localDate, new Date(Date.parse(`${fixture.localDate}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10));\n    assert.ok(result.daylightDurationMinutes && result.daylightDurationMinutes > 0);
    assert.ok(result.varaAtSunrise, fixture.localDate);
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


test("matches independent Swiss Ephemeris sunrise and Panchang fixtures across regions", () => {
  // Independent references: Swiss Ephemeris 2.10.03, rise_trans with the
  // Moshier ephemeris at standard refraction, then calc_ut apparent geocentric
  // Sun/Moon positions and the declared linearized mean Lahiri model.
  // Sunrise is allowed a 3-minute cross-engine envelope; discrete Panchang
  // classifications are checked separately. This is not practitioner approval.
  const fixtures = [
    {
      localDate: "2024-04-08",
      timeZone: "Asia/Kolkata",
      latitude: 26.9124,
      longitude: 75.7873,
      sunriseUtc: "2024-04-08T00:39:59.860Z",
      paksha: "Krishna",
      tithiNumber: 15,
      tithiName: "Amavasya",
      karana: "Chatushpada",
      yoga: "Indra",
      nakshatra: "Uttara Bhadrapada",
      pada: 4,
    },
    {
      localDate: "2024-03-10",
      timeZone: "America/New_York",
      latitude: 40.7128,
      longitude: -74.006,
      sunriseUtc: "2024-03-10T11:14:55.930Z",
      paksha: "Shukla",
      tithiNumber: 1,
      tithiName: "Pratipada",
      karana: "Kimstughna",
      yoga: "Shubha",
      nakshatra: "Purva Bhadrapada",
      pada: 3,
    },
    {
      localDate: "2024-12-21",
      timeZone: "Australia/Sydney",
      latitude: -33.8688,
      longitude: 151.2093,
      sunriseUtc: "2024-12-20T18:41:22.040Z",
      paksha: "Krishna",
      tithiNumber: 6,
      tithiName: "Shashthi",
      karana: "Vanija",
      yoga: "Priti",
      nakshatra: "Magha",
      pada: 4,
    },
    {
      localDate: "2024-10-02",
      timeZone: "Asia/Kolkata",
      latitude: 25.3176,
      longitude: 82.9739,
      sunriseUtc: "2024-10-02T00:20:45.720Z",
      paksha: "Krishna",
      tithiNumber: 15,
      tithiName: "Amavasya",
      karana: "Chatushpada",
      yoga: "Brahma",
      nakshatra: "Uttara Phalguni",
      pada: 4,
    },
    {
      localDate: "2025-03-14",
      timeZone: "Asia/Kolkata",
      latitude: 23.1765,
      longitude: 75.7885,
      sunriseUtc: "2025-03-14T01:06:45.470Z",
      paksha: "Shukla",
      tithiNumber: 15,
      tithiName: "Purnima",
      karana: "Bava",
      yoga: "Shula",
      nakshatra: "Uttara Phalguni",
      pada: 1,
    },
  ] as const;

  for (const fixture of fixtures) {
    const result = calculatePanchangAtLocalSunrise(fixture);
    assert.ok(result.sunrise, fixture.localDate);
    assert.equal(result.sunrise.localDate, fixture.localDate);
    assert.equal(result.sunrise.timeZone, fixture.timeZone);
    assert.equal(result.releaseStatus, "research_only");
    assert.equal(result.algorithm, "geocentric-sun-moon-elongation-at-local-sunrise-v5");
    const actualSunriseMs = Date.parse(result.sunrise.utcInstant);
    assert.ok(result.tithiBoundaries, fixture.localDate);
    const tithiStartMs = Date.parse(result.tithiBoundaries.tithiStart.utcInstant);
    const tithiEndMs = Date.parse(result.tithiBoundaries.tithiEnd.utcInstant);
    assert.ok(tithiStartMs < actualSunriseMs, fixture.localDate);
    assert.ok(actualSunriseMs < tithiEndMs, fixture.localDate);
    assert.ok(result.tithiBoundaries.durationMinutes > 0, fixture.localDate);
    assert.ok(result.tithiBoundaries.durationMinutes < 48 * 60, fixture.localDate);
    const expectedSunriseMs = Date.parse(fixture.sunriseUtc);
    assert.ok(
      Math.abs(actualSunriseMs - expectedSunriseMs) <= 3 * 60_000,
      `sunrise mismatch for ${fixture.localDate}: ${result.sunrise.utcInstant}`,
    );
    assert.equal(result.tithiAtSunrise?.paksha, fixture.paksha, fixture.localDate);
    assert.equal(result.tithiAtSunrise?.number, fixture.tithiNumber, fixture.localDate);
    assert.equal(result.tithiAtSunrise?.name, fixture.tithiName, fixture.localDate);
    assert.equal(result.karanaAtSunrise?.name, fixture.karana, fixture.localDate);
    assert.equal(result.yogaAtSunrise?.name, fixture.yoga, fixture.localDate);
    assert.equal(result.nakshatraAtSunrise?.nakshatra, fixture.nakshatra, fixture.localDate);
    assert.equal(result.nakshatraAtSunrise?.pada, fixture.pada, fixture.localDate);
  }
});

test("matches an official Rashtriya Panchang Central Station daily reference", () => {
  // Official IMD/PAC Rashtriya Panchang daily page for 11 Dec 2026:
  // Tithi: Shukla Dvitiya ends at 11:24 IST; Central Station sunrise 06:31 IST.
  // Independent astronomical cross-check: Swiss Ephemeris 2.10.03 Moshier,
  // apparent geocentric Sun/Moon, PAC Central Station (82°30'E, 23°11'N).
  // Sunrise: 2026-12-11T01:00:54Z; Dvitiya end: 2026-12-11T05:53:28Z.
  // The official printed end time is minute-rounded (11:24 IST).
  // This tests only the Central Station day-assignment reference, not the
  // complete variable-ayanamsha Rashtriya Panchang profile.
  const result = calculatePanchangAtLocalSunrise({
    localDate: "2026-12-11",
    timeZone: "Asia/Kolkata",
    latitude: 23 + 11 / 60,
    longitude: 82.5,
  });

  assert.ok(result.sunrise);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.tithiAtSunrise?.paksha, "Shukla");
  assert.equal(result.tithiAtSunrise?.number, 2);
  assert.equal(result.tithiAtSunrise?.name, "Dvitiya");
  assert.ok(result.tithiBoundaries);

  const expectedSunriseMs = Date.parse("2026-12-11T01:00:54.000Z");
  const expectedTithiEndMs = Date.parse("2026-12-11T05:53:28.000Z");
  const actualSunriseMs = Date.parse(result.sunrise.utcInstant);
  const actualTithiEndMs = Date.parse(result.tithiBoundaries.tithiEnd.utcInstant);

  assert.ok(
    Math.abs(actualSunriseMs - expectedSunriseMs) <= 3 * 60_000,
    `Central Station sunrise mismatch: ${result.sunrise.utcInstant}`,
  );
  assert.ok(
    Math.abs(actualTithiEndMs - expectedTithiEndMs) <= 3 * 60_000,
    `Dvitiya ending mismatch: ${result.tithiBoundaries.tithiEnd.utcInstant}`,
  );
});


test("classifies all seven Varas from the local Gregorian weekday", () => {
  const fixtures = [
    ["2026-12-13", "Ravivara", "रविवार"],
    ["2026-12-14", "Somavara", "सोमवार"],
    ["2026-12-15", "Mangalavara", "मंगलवार"],
    ["2026-12-16", "Budhavara", "बुधवार"],
    ["2026-12-17", "Guruvara", "गुरुवार"],
    ["2026-12-18", "Shukravara", "शुक्रवार"],
    ["2026-12-19", "Shanivara", "शनिवार"],
  ] as const;
  fixtures.forEach(([date, name, nameHi], index) => {
    assert.deepEqual(classifyVara(date), { ordinal: index + 1, name, nameHi });
  });
});

test("rejects invalid Vara calendar dates", () => {
  assert.throws(() => classifyVara("2026-02-30"), /valid local calendar date/);
  assert.throws(() => classifyVara("12-13-2026"), /YYYY-MM-DD/);
});


test("keeps sunrise, sunset and next sunrise in chronological sunrise-to-sunrise order", () => {
  const result = calculatePanchangAtLocalSunrise({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  });
  assert.ok(result.sunrise);
  assert.ok(result.sunset);
  assert.ok(result.nextSunrise);
  const sunrise = Date.parse(result.sunrise.utcInstant);
  const sunset = Date.parse(result.sunset.utcInstant);
  const nextSunrise = Date.parse(result.nextSunrise.utcInstant);
  assert.ok(sunrise < sunset, "sunset must follow the day's sunrise");
  assert.ok(sunset < nextSunrise, "next sunrise must follow sunset");
  assert.equal(result.daylightDurationMinutes, (sunset - sunrise) / 60_000);
});
