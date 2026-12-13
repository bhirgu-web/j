import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateKundliResearchPreview } from "./kundli-calculation";
import { buildKundliCalculationProvenance } from "./kundli-provenance.builder";

const provenance = buildKundliCalculationProvenance({
  calculationId: "kundli-preview-integration-001",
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
});

test("Kundli preview returns validated provenance only when explicitly supplied", () => {
  const without = calculateKundliResearchPreview({
    utcInstant: provenance.utcInstant,
    latitude: provenance.location.latitude,
    longitude: provenance.location.longitude,
  });
  assert.equal(without.calculationProvenance, undefined);

  const withProvenance = calculateKundliResearchPreview({
    utcInstant: provenance.utcInstant,
    latitude: provenance.location.latitude,
    longitude: provenance.location.longitude,
    provenance,
  });
  assert.deepEqual(withProvenance.calculationProvenance, provenance);
  assert.equal(withProvenance.releaseStatus, "research_only");
});

test("Kundli preview rejects provenance for a different instant or coordinates", () => {
  assert.throws(
    () => calculateKundliResearchPreview({
      utcInstant: "1990-05-20T09:06:00.000Z",
      latitude: provenance.location.latitude,
      longitude: provenance.location.longitude,
      provenance,
    }),
    /match the calculation instant/,
  );
  assert.throws(
    () => calculateKundliResearchPreview({
      utcInstant: provenance.utcInstant,
      latitude: 26.9,
      longitude: provenance.location.longitude,
      provenance,
    }),
    /match the calculation instant/,
  );
});
