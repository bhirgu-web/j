import { strict as assert } from "node:assert";
import { test } from "node:test";
import { toNathonnataSolarPeriod, validateShadbalaBirthInputContext } from "./shadbala-input-context.research";
import type { ShadbalaBirthInputContext } from "./shadbala-input-context.research";

const fixture: ShadbalaBirthInputContext = {
  provenance: {
    calculationId: "calc:birth-001",
    schemaVersion: "1.0.0",
    calculationVersion: "kundli-research-v1",
    profile: {
      domain: "kundli",
      profileId: "kundli-lahiri-research",
      profileVersion: "1.0.0",
      releaseStatus: "research_only",
    },
    utcInstant: "1990-05-20T09:05:00.000Z",
    localInput: {
      date: "1990-05-20",
      time: "14:35:00",
      timeZone: "Asia/Kolkata",
      utcOffsetSeconds: 19800,
    },
    location: {
      latitude: 26.9124,
      longitude: 75.7873,
      elevationMeters: 430,
      sourceProvider: "fixture-geocoder",
      sourceReference: "place:jaipur",
    },
    provider: { name: "astronomy-engine", version: "2.1.19" },
    conventions: {
      zodiac: "sidereal",
      ayanamsha: "lahiri-linearized-mean-j2000-tt-v2",
      ayanamshaVersion: "research-v2",
      lunarNode: "mean",
      houseSystem: "whole-sign",
      boundaryPolicy: "half-open",
      roundingPolicy: "no-rounding-before-classification",
    },
    warnings: [],
    limitations: ["fixture only"],
    generatedAtUtc: "2026-12-13T00:00:00.000Z",
  },
  sunrise: {
    utcInstant: "1990-05-20T00:32:00.000Z",
    algorithmId: "solar-event-fixture-v1",
    sourceReferenceIds: ["fixture:sunrise"],
  },
  sunset: {
    utcInstant: "1990-05-20T13:40:00.000Z",
    algorithmId: "solar-event-fixture-v1",
    sourceReferenceIds: ["fixture:sunset"],
  },
};

test("validates reproducible birth civil-time and source-backed solar context", () => {
  const result = validateShadbalaBirthInputContext(fixture);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.birthUtcInstant, fixture.provenance.utcInstant);
  assert.equal(result.localBirth.timeZone, "Asia/Kolkata");
  assert.equal(result.sunrise.sourceReferenceIds[0], "fixture:sunrise");
  assert.equal(result.birthSolarPhase, "daytime");
  assert.equal(result.birthSolarPeriod, "day");
  assert.equal(toNathonnataSolarPeriod(result), "day");
  assert.ok(result.limitations.some((item) => item.includes("does not calculate Kala Bala")));
});

test("does not assume birth must occur between sunrise and sunset", () => {
  const nightBirth = {
    ...fixture,
    provenance: {
      ...fixture.provenance,
      utcInstant: "1990-05-20T17:30:00.000Z",
      localInput: { ...fixture.provenance.localInput, time: "23:00:00" },
    },
  };
  const result = validateShadbalaBirthInputContext(nightBirth);
  assert.equal(result.localBirth.time, "23:00:00");
  assert.ok(Date.parse(result.birthUtcInstant) > Date.parse(result.sunset.utcInstant));
  assert.equal(result.birthSolarPhase, "after_sunset");
  assert.equal(result.birthSolarPeriod, "night");
  assert.equal(toNathonnataSolarPeriod(result), "night");
});

test("rejects Panchang provenance for a Kundli Shadbala birth context", () => {
  const invalid = {
    ...fixture,
    provenance: {
      ...fixture.provenance,
      profile: {
        ...fixture.provenance.profile,
        domain: "panchang",
        panchangKind: "local_location",
      },
    },
  };
  assert.throws(() => validateShadbalaBirthInputContext(invalid as any), /Kundli calculation profile/);
});

test("rejects solar events outside the birth local civil date", () => {
  const invalid = {
    ...fixture,
    sunrise: { ...fixture.sunrise, utcInstant: "1990-05-19T17:59:00.000Z" },
  };
  assert.throws(() => validateShadbalaBirthInputContext(invalid), /sunrise must fall within/);
});

test("rejects reversed, unreferenced and malformed solar event inputs", () => {
  assert.throws(() => validateShadbalaBirthInputContext({
    ...fixture,
    sunrise: { ...fixture.sunrise, utcInstant: fixture.sunset.utcInstant },
  }), /Sunrise must occur before sunset/);
  assert.throws(() => validateShadbalaBirthInputContext({
    ...fixture,
    sunset: { ...fixture.sunset, sourceReferenceIds: [] },
  }), /sunset requires one or more source reference IDs/);
  assert.throws(() => validateShadbalaBirthInputContext({
    ...fixture,
    sunrise: { ...fixture.sunrise, utcInstant: "not-a-date" },
  }), /sunrise must be a canonical/);
});

test("rejects mismatched birth instant, offset and missing original local civil input", () => {
  assert.throws(() => validateShadbalaBirthInputContext({
    ...fixture,
    provenance: {
      ...fixture.provenance,
      localInput: { ...fixture.provenance.localInput, utcOffsetSeconds: 0 },
    },
  }), /UTC offset does not match/);
  assert.throws(() => validateShadbalaBirthInputContext({
    ...fixture,
    provenance: {
      ...fixture.provenance,
      localInput: { ...fixture.provenance.localInput, timeZone: "Invalid/Zone" },
    },
  }), /valid IANA timezone/);
});

test("classifies a pre-sunrise birth on the same local civil date", () => {
  const beforeSunrise = validateShadbalaBirthInputContext({
    ...fixture,
    provenance: {
      ...fixture.provenance,
      utcInstant: "1990-05-20T00:00:00.000Z",
      localInput: { ...fixture.provenance.localInput, time: "05:30:00" },
    },
  });
  assert.equal(beforeSunrise.birthSolarPhase, "before_sunrise");
  assert.equal(beforeSunrise.birthSolarPeriod, "night");
});

test("classifies solar boundary instants without silently assigning a Bala score", () => {
  const atSunrise = validateShadbalaBirthInputContext({
    ...fixture,
    provenance: { ...fixture.provenance, utcInstant: fixture.sunrise.utcInstant, localInput: { ...fixture.provenance.localInput, time: "06:02:00" } },
  });
  const atSunset = validateShadbalaBirthInputContext({
    ...fixture,
    provenance: { ...fixture.provenance, utcInstant: fixture.sunset.utcInstant, localInput: { ...fixture.provenance.localInput, time: "19:10:00" } },
  });
  assert.equal(atSunrise.birthSolarPhase, "sunrise_boundary");
  assert.equal(atSunset.birthSolarPhase, "sunset_boundary");
  assert.equal(atSunrise.birthSolarPeriod, "boundary_unresolved");
  assert.equal(atSunset.birthSolarPeriod, "boundary_unresolved");
  assert.throws(() => toNathonnataSolarPeriod(atSunrise), /unresolved at the exact/);
  assert.throws(() => toNathonnataSolarPeriod(atSunset), /unresolved at the exact/);
});

test("rejects forged or internally inconsistent Nathonnata solar metadata", () => {
  const valid = validateShadbalaBirthInputContext(fixture);
  assert.throws(() => toNathonnataSolarPeriod({
    ...valid,
    birthSolarPhase: "after_sunset",
  } as any), /inconsistent solar phase metadata/);
  assert.throws(() => toNathonnataSolarPeriod({
    ...valid,
    birthSolarPeriod: "night",
  } as any), /inconsistent solar phase metadata/);
  assert.throws(() => toNathonnataSolarPeriod({
    ...valid,
    sunrise: { ...valid.sunrise, utcInstant: "invalid" },
  } as any), /canonical birth, sunrise and sunset/);
});
