import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildKundliCalculationProvenance } from "./kundli-provenance.builder";

const valid = {
  calculationId: "kundli-test-001",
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
    sourceProvider: "test-place-registry",
    sourceReference: "place:jaipur-test",
  },
  generatedAtUtc: "2026-12-13T12:00:00.000Z",
};

test("builds validated Kundli provenance from explicit local birth and resolved place inputs", () => {
  const result = buildKundliCalculationProvenance(valid);
  assert.equal(result.profile.domain, "kundli");
  assert.equal(result.profile.profileId, "kundli-lahiri-research");
  assert.equal(result.utcInstant, valid.utcInstant);
  assert.deepEqual(result.localInput, valid.localInput);
  assert.deepEqual(result.location, valid.location);
  assert.equal(result.conventions.houseSystem, "whole-sign");
  assert.ok(result.limitations.some((item) => item.includes("does not calculate sunrise")));
});

test("rejects local wall-clock data that does not resolve to the supplied UTC instant", () => {
  assert.throws(
    () => buildKundliCalculationProvenance({
      ...valid,
      localInput: { ...valid.localInput, time: "14:36:00" },
    }),
    /does not match the supplied UTC instant/,
  );
});

test("rejects unverified or invalid location metadata rather than inventing defaults", () => {
  assert.throws(
    () => buildKundliCalculationProvenance({
      ...valid,
      location: { ...valid.location, sourceReference: "" },
    }),
    /Location source reference/,
  );
  assert.throws(
    () => buildKundliCalculationProvenance({
      ...valid,
      location: { ...valid.location, latitude: 91 },
    }),
    /Latitude/,
  );
});

test("rejects non-canonical UTC and missing generation timestamp", () => {
  assert.throws(
    () => buildKundliCalculationProvenance({ ...valid, utcInstant: "1990-05-20T14:35:00+05:30" }),
    /canonical ISO-8601 UTC/,
  );
  assert.throws(
    () => buildKundliCalculationProvenance({ ...valid, generatedAtUtc: "" }),
    /Generated-at value/,
  );
});
