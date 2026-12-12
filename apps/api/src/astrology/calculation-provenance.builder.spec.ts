import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ResolvedBirthTime } from "./birth-time";
import { ResolvedBirthLocation } from "./location";
import { buildCalculationProvenance } from "./calculation-provenance.builder";

const birthTime: ResolvedBirthTime = {
  localDate: "2000-01-01",
  localTime: "12:00:00",
  timeZone: "Asia/Kolkata",
  utcInstant: "2000-01-01T06:30:00.000Z",
  utcOffsetSeconds: 19800,
  runtimeVersions: { node: "22.13.0", icu: "76.1", timeZoneDatabase: "2025a" },
};

const location: ResolvedBirthLocation = {
  localityName: "Jaipur",
  localityType: "city",
  subdistrictName: "Jaipur",
  districtName: "Jaipur",
  stateProvinceName: "Rajasthan",
  countryName: "India",
  countryCode: "IN",
  latitude: 26.9124,
  longitude: 75.7873,
  elevationMeters: 430,
  timeZone: "Asia/Kolkata",
  sourceProvider: "government_registry",
  sourcePlaceId: "fixture:jaipur",
  administrativeHierarchy: [
    { level: "locality", name: "Jaipur" },
    { level: "subdistrict", name: "Jaipur" },
    { level: "district", name: "Jaipur" },
    { level: "state", name: "Rajasthan" },
    { level: "country", name: "India", code: "IN" },
  ],
  displayLabel: "Jaipur, Jaipur, Jaipur, Rajasthan, India",
};

const input = () => ({
  calculationId: "kundli-fixture-1",
  calculationVersion: "kundli-research-0.1.0",
  profile: {
    domain: "kundli" as const,
    profileId: "parashari-lahiri-whole-sign",
    profileVersion: "1.0.0",
    releaseStatus: "research_only" as const,
  },
  birthTime,
  location,
  provider: { name: "astronomy-engine", version: "2.1.19" },
  conventions: {
    zodiac: "sidereal" as const,
    ayanamsha: "lahiri-linearized-mean-j2000-tt-v2",
    ayanamshaVersion: "research-v2",
    lunarNode: "mean" as const,
    houseSystem: "whole-sign",
    boundaryPolicy: "exact-boundary-v1",
    roundingPolicy: "retain-full-precision",
  },
  warnings: ["Research-only."],
  limitations: ["Not practitioner-approved."],
  generatedAtUtc: "2024-01-01T00:00:00.000Z",
});

test("builds a provenance envelope from resolved birth time and location", () => {
  const result = buildCalculationProvenance(input());
  assert.equal(result.utcInstant, birthTime.utcInstant);
  assert.equal(result.localInput.utcOffsetSeconds, 19800);
  assert.equal(result.location.sourceReference, "fixture:jaipur");
  assert.equal(result.profile.domain, "kundli");
});

test("rejects mismatched birth-time and location timezones", () => {
  const value = input();
  value.birthTime = { ...birthTime, timeZone: "Etc/UTC" };
  assert.throws(() => buildCalculationProvenance(value), /timezone must match/);
});
