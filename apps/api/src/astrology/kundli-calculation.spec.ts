import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import {
  calculateKundliResearchPreview,
  calculateLinearizedLahiriAyanamsha,
  calculateTropicalAscendant,
} from "./kundli-calculation";

const instant = "1990-05-20T09:05:00.000Z";

function dms(degrees: number, minutes: number, seconds: number): number {
  return degrees + minutes / 60 + seconds / 3600;
}

function angularErrorArcseconds(actualDegrees: number, expectedDegrees: number): number {
  return Math.abs(actualDegrees - expectedDegrees) * 3600;
}

test("mean Lahiri reference agrees with published J2000 anchor within 0.1 arcsecond", () => {
  // Swiss Ephemeris documentation: 1 Jan 2000, 12:00 TT, mean Lahiri = 23°51'25.5324".
  const value = calculateLinearizedLahiriAyanamsha(new Date("2000-01-01T12:00:00.000Z"));
  assert.ok(angularErrorArcseconds(value, dms(23, 51, 25.5324)) < 0.1);
});

test("mean Lahiri linear model tracks published 2019 and 2020 IAE comparison values", () => {
  // Swiss Ephemeris Appendix E reproduces IAE 2019 mean ayanamsha values at 12:00 TT.
  const references = [
    { utc: "2019-01-01T12:00:00.000Z", expected: dms(24, 7, 21.1353) },
    { utc: "2020-01-01T12:00:00.000Z", expected: dms(24, 8, 11.3962) },
  ];
  for (const reference of references) {
    const actual = calculateLinearizedLahiriAyanamsha(new Date(reference.utc));
    assert.ok(
      angularErrorArcseconds(actual, reference.expected) < 0.15,
      `mean Lahiri reference mismatch for ${reference.utc}: ${angularErrorArcseconds(actual, reference.expected)} arcseconds`,
    );
  }
});

test("tropical ascendant is finite and normalized for Jaipur", () => {
  const value = calculateTropicalAscendant(new Date(instant), 26.9124, 75.7873);
  assert.ok(Number.isFinite(value));
  assert.ok(value >= 0 && value < 360);
});

test("research preview returns all nine grahas, Lagna, nakshatra/pada and tithi", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.planets.length, 9);
  assert.equal(result.ascendant.wholeSignHouse, 1);
  assert.ok(result.planets.every((planet) => planet.longitudeDegrees >= 0 && planet.longitudeDegrees < 360));
  assert.ok(result.planets.every((planet) => planet.pada >= 1 && planet.pada <= 4));
  assert.ok(result.planets.every((planet) => planet.wholeSignHouse >= 1 && planet.wholeSignHouse <= 12));
  assert.ok(result.tithi.number >= 1 && result.tithi.number <= 15);
  assert.ok(["Shukla", "Krishna"].includes(result.tithi.paksha));
  assert.equal(result.settings.ayanamsha, "lahiri-linearized-mean-j2000-tt-v2");
  assert.ok(result.limitations.length >= 5);
});

test("research preview rejects invalid timestamps and coordinates", () => {
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: "not-a-date", latitude: 0, longitude: 0 }), /ISO-8601/);
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: instant, latitude: 91, longitude: 0 }), /Latitude/);
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: instant, latitude: 0, longitude: 181 }), /Longitude/);
});


test("ephemeris adapter declares a consistent geocentric true-ecliptic-of-date frame", () => {
  const bodies = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const;
  for (const body of bodies) {
    const result = calculateGeocentricTropicalLongitude(body, new Date(instant));
    assert.equal(result.body, body);
    assert.equal(result.frame, "geocentric_true_ecliptic_of_date");
    assert.equal(result.zodiac, "tropical");
    assert.equal(result.provider, "astronomy-engine");
    assert.equal(result.providerVersion, "2.1.19");
    assert.ok(Number.isFinite(result.longitudeDegrees));
    assert.ok(result.longitudeDegrees >= 0 && result.longitudeDegrees < 360);
    assert.ok(Number.isFinite(result.latitudeDegrees));
    // Astronomy Engine's lunar spherical routine does not expose the same
    // optional aberration switch as GeoVector/SunPosition.
    assert.equal(result.aberrationCorrected, body !== "moon");
  }
});
