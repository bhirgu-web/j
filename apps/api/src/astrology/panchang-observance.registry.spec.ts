import assert from "node:assert/strict";
import test from "node:test";
import {
  createPanchangObservanceRegistry,
  listDateAnchoredPanchangObservances,
  validatePanchangObservanceEntry,
  type PanchangObservanceEntry,
} from "./panchang-observance.registry";

const base: PanchangObservanceEntry = {
  observanceId: "ekadashi",
  version: "1.0.0",
  nameEn: "Ekadashi",
  nameHi: "एकादशी",
  profileKind: "local_location",
  regionCodes: ["IN-RJ"],
  rule: {
    kind: "panchang_limb",
    limb: "tithi",
    index: 11,
    paksha: "shukla",
    observanceMoment: "sunrise",
    monthSystem: "amanta",
  },
  releaseStatus: "research_only",
  sourceReferenceIds: [],
  reviewerId: null,
  reviewedAtUtc: null,
  approvedBy: null,
  approvedAtUtc: null,
  limitations: ["Research-only sample rule; no date is resolved by this registry."],
};

test("validates and normalizes a research observance without inventing sources", () => {
  const entry = validatePanchangObservanceEntry(base);
  assert.equal(entry.observanceId, "ekadashi");
  assert.deepEqual(entry.sourceReferenceIds, []);
  assert.equal(entry.releaseStatus, "research_only");
});

test("approved entries require source and practitioner review provenance", () => {
  assert.throws(() => validatePanchangObservanceEntry({
    ...base,
    releaseStatus: "approved",
  }), /source reference/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base,
    releaseStatus: "approved",
    sourceReferenceIds: ["source-ekadashi"],
    reviewerId: "reviewer-1",
    reviewedAtUtc: null,
    approvedBy: "approver-1",
    approvedAtUtc: "2026-12-12T13:00:00Z",
  }), /canonical UTC/);
});

test("accepts approved entries only with source and canonical UTC review timestamp", () => {
  const entry = validatePanchangObservanceEntry({
    ...base,
    releaseStatus: "approved",
    sourceReferenceIds: ["source-ekadashi"],
    reviewerId: "reviewer-1",
    reviewedAtUtc: "2026-12-12T12:00:00Z",
    approvedBy: "approver-1",
    approvedAtUtc: "2026-12-12T13:00:00Z",
  });
  assert.equal(entry.releaseStatus, "approved");
});

test("validates solar ingress and fixed-date rule boundaries", () => {
  assert.doesNotThrow(() => validatePanchangObservanceEntry({
    ...base,
    observanceId: "makara-sankranti",
    rule: { kind: "solar_ingress", signIndex: 9, observanceMoment: "ingress_instant" },
  }));
  assert.doesNotThrow(() => validatePanchangObservanceEntry({
    ...base,
    observanceId: "gregorian-date",
    rule: { kind: "fixed_gregorian", month: 2, day: 29 },
  }));
  assert.throws(() => validatePanchangObservanceEntry({
    ...base,
    rule: { kind: "solar_ingress", signIndex: 12, observanceMoment: "ingress_instant" },
  }), /signIndex/);
});

test("rejects out-of-range tithi and invalid regional codes", () => {
  assert.throws(() => validatePanchangObservanceEntry({
    ...base,
    rule: { kind: "panchang_limb", limb: "tithi", index: 16, observanceMoment: "sunrise" },
  }), /index/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base,
    regionCodes: ["rajasthan"],
  }), /regionCodes/);
});

test("keeps local and Rashtriya observances in separate profile queries", () => {
  const registry = createPanchangObservanceRegistry([
    base,
    {
      ...base,
      observanceId: "national-reference",
      profileKind: "rashtriya_central_station",
    },
  ]);
  assert.equal(registry.list("local_location").length, 1);
  assert.equal(registry.list("rashtriya_central_station").length, 1);
  assert.equal(registry.get("ekadashi", "1.0.0")?.profileKind, "local_location");
});

test("rejects duplicate observance versions", () => {
  assert.throws(() => createPanchangObservanceRegistry([base, base]), /Duplicate observance/);
});

test("rejects impossible fixed and manually verified calendar dates", () => {
  assert.throws(() => validatePanchangObservanceEntry({
    ...base,
    rule: { kind: "fixed_gregorian", month: 2, day: 31 },
  }), /month\/day is invalid/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base,
    rule: { kind: "manually_verified_date", localDate: "2026-02-30", verificationNote: "reviewed" },
  }), /ISO local date/);
  assert.doesNotThrow(() => validatePanchangObservanceEntry({
    ...base,
    rule: { kind: "fixed_gregorian", month: 2, day: 29 },
  }));
});


test("resolves approved fixed and manually verified dates by profile and region", () => {
  const fixed: PanchangObservanceEntry = {
    ...base,
    observanceId: "new-year-fixed",
    rule: { kind: "fixed_gregorian", month: 1, day: 1 },
    releaseStatus: "approved",
    sourceReferenceIds: ["source-fixed"],
    reviewerId: "reviewer-1",
    reviewedAtUtc: "2026-12-12T12:00:00Z",
    approvedBy: "approver-1",
    approvedAtUtc: "2026-12-12T13:00:00Z",
  };
  const manual: PanchangObservanceEntry = {
    ...base,
    observanceId: "reviewed-local-date",
    rule: { kind: "manually_verified_date", localDate: "2026-12-13", verificationNote: "Verified by regional calendar reviewer." },
    releaseStatus: "approved",
    sourceReferenceIds: ["source-manual"],
    reviewerId: "reviewer-2",
    reviewedAtUtc: "2026-12-12T12:00:00Z",
    approvedBy: "approver-2",
    approvedAtUtc: "2026-12-12T13:00:00Z",
  };
  const national = { ...fixed, observanceId: "national-fixed", profileKind: "rashtriya_central_station" as const };
  const research = { ...base, observanceId: "research-fixed", rule: { kind: "fixed_gregorian" as const, month: 12, day: 13 } };
  const entries = [fixed, manual, national, research];

  const local = listDateAnchoredPanchangObservances(entries, {
    localDate: "2026-12-13",
    profileKind: "local_location",
    regionCode: "IN-RJ",
  });
  assert.deepEqual(local.map((entry) => entry.observanceId), ["reviewed-local-date"]);
  const withResearch = listDateAnchoredPanchangObservances(entries, {
    localDate: "2026-12-13",
    profileKind: "local_location",
    regionCode: "IN-RJ",
    includeNonApproved: true,
  });
  assert.deepEqual(withResearch.map((entry) => entry.observanceId), ["reviewed-local-date", "research-fixed"]);
  const nationalOnly = listDateAnchoredPanchangObservances(entries, {
    localDate: "2026-01-01",
    profileKind: "rashtriya_central_station",
    regionCode: "IN-RJ",
  });
  assert.deepEqual(nationalOnly.map((entry) => entry.observanceId), ["national-fixed"]);
});

test("does not resolve astronomical limb rules from a calendar date alone", () => {
  assert.deepEqual(listDateAnchoredPanchangObservances([base], {
    localDate: "2026-12-13",
    profileKind: "local_location",
    regionCode: "IN-RJ",
    includeNonApproved: true,
  }), []);
});

test("rejects invalid date, profile and region in observance date queries", () => {
  assert.throws(() => listDateAnchoredPanchangObservances([base], {
    localDate: "2026-02-30", profileKind: "local_location", regionCode: "IN-RJ",
  }), /valid ISO localDate/);
  assert.throws(() => listDateAnchoredPanchangObservances([base], {
    localDate: "2026-12-13", profileKind: "rashtriya_central_station", regionCode: "rajasthan",
  }), /regionCode/);
});

test("requires paksha for tithi observances and rejects paksha on other limbs", () => {
  const { paksha: _paksha, ...withoutPaksha } = base.rule as Extract<PanchangObservanceEntry["rule"], { kind: "panchang_limb" }>;
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, rule: withoutPaksha,
  }), /must specify Shukla or Krishna paksha/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, rule: { kind: "panchang_limb", limb: "nakshatra", index: 1, paksha: "shukla", observanceMoment: "sunrise" },
  }), /Paksha is valid only/);
});


test("rejects whitespace, oversized and duplicate observance source references", () => {
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, sourceReferenceIds: [" source-ekadashi"],
  }), /trimmed, non-empty identifiers/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, sourceReferenceIds: ["x".repeat(161)],
  }), /trimmed, non-empty identifiers/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, sourceReferenceIds: ["source-ekadashi", "source-ekadashi"],
  }), /must be unique/);
});

test("rejects empty or non-text observance limitations", () => {
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, limitations: ["   "],
  }), /limitations must be an array/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, limitations: [42] as unknown as string[],
  }), /limitations must be an array/);
});

test("rejects unknown top-level and date-rule fields", () => {
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, clientApproved: true,
  } as PanchangObservanceEntry), /unsupported fields/);
  assert.throws(() => validatePanchangObservanceEntry({
    ...base, rule: { ...base.rule, hiddenOverride: true },
  } as unknown as PanchangObservanceEntry), /unsupported fields or kind/);
});
