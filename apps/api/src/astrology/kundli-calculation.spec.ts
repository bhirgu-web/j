import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  calculateKundliResearchPreview,
  calculateLinearizedLahiriAyanamsha,
  calculateTropicalAscendant,
} from "./kundli-calculation";

const instant = "1990-05-20T09:05:00.000Z";

test("linearized Lahiri reference is stable at its declared J2000 epoch", () => {
  const value = calculateLinearizedLahiriAyanamsha(new Date("2000-01-01T12:00:00.000Z"));
  assert.ok(Math.abs(value - (23 + 51 / 60 + 25.532 / 3600)) < 1e-10);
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
  assert.equal(result.settings.ayanamsha, "lahiri-linearized-j2000-v1");
  assert.ok(result.limitations.length >= 5);
});

test("research preview rejects invalid timestamps and coordinates", () => {
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: "not-a-date", latitude: 0, longitude: 0 }), /ISO-8601/);
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: instant, latitude: 91, longitude: 0 }), /Latitude/);
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: instant, latitude: 0, longitude: 181 }), /Longitude/);
});
