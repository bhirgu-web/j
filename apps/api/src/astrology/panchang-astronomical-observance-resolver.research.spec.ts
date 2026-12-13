import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveAstronomicalPanchangObservancesResearch,
} from "./panchang-astronomical-observance-resolver.research";
import type { PanchangObservanceEntry } from "./panchang-observance.registry";
import type { PanchangDayTransition } from "./panchang-day-transition-enumerator.research";

const base: PanchangObservanceEntry = {
  observanceId: "ekadashi",
  version: "1.0.0",
  nameEn: "Ekadashi",
  nameHi: "एकादशी",
  profileKind: "local_location",
  regionCodes: ["IN-RJ"],
  rule: { kind: "panchang_limb", limb: "tithi", index: 11, paksha: "shukla", observanceMoment: "sunrise", monthSystem: "amanta" },
  releaseStatus: "approved",
  sourceReferenceIds: ["reviewed-source"],
  reviewerId: "reviewer-1",
  reviewedAtUtc: "2026-12-12T12:00:00Z",
  approvedBy: "approver-1",
  approvedAtUtc: "2026-12-12T13:00:00Z",
  limitations: [],
};

const transitions: PanchangDayTransition[] = [
  { limb: "tithi", utcInstant: "2026-12-13T10:00:00.000Z", localDateTime: "2026-12-13 15:30", boundaryDegrees: 132 },
  { limb: "nakshatra", utcInstant: "2026-12-13T12:00:00.000Z", localDateTime: "2026-12-13 17:30", boundaryDegrees: 120 },
];

function input(overrides: Record<string, unknown> = {}) {
  return {
    localDate: "2026-12-13",
    profileKind: "local_location" as const,
    regionCode: "IN-RJ",
    monthSystem: "amanta" as const,
    startUtc: "2026-12-12T18:30:00.000Z",
    endUtc: "2026-12-13T18:30:00.000Z",
    timeZone: "Asia/Kolkata",
    startIndexes: { tithi: 11, karana: 20, yoga: 5, nakshatra: 12 },
    moments: { sunrise: "2026-12-13T01:00:00.000Z" },
    transitions,
    ...overrides,
  };
}

test("resolves an approved tithi rule at the supplied sunrise instant", () => {
  const result = resolveAstronomicalPanchangObservancesResearch([base], input());
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.resolved.length, 1);
  assert.equal(result.resolved[0].observanceId, "ekadashi");
  assert.equal(result.resolved[0].matchedAtUtc, "2026-12-13T01:00:00.000Z");
});

test("does not match a tithi after its transition has ended", () => {
  const result = resolveAstronomicalPanchangObservancesResearch([base], input({
    moments: { sunrise: "2026-12-13T11:00:00.000Z" },
  }));
  assert.deepEqual(result.resolved, []);
});

test("supports full-day overlap when the requested limb occurs during the day", () => {
  const fullDay: PanchangObservanceEntry = {
    ...base,
    observanceId: "tithi-during-day",
    rule: { kind: "panchang_limb", limb: "tithi", index: 11, paksha: "shukla", observanceMoment: "full_day", monthSystem: "amanta" },
  };
  const result = resolveAstronomicalPanchangObservancesResearch([fullDay], input({
    startIndexes: { tithi: 10, karana: 20, yoga: 5, nakshatra: 12 },
  }));
  assert.equal(result.resolved.length, 1);
  assert.equal(result.resolved[0].matchedAtUtc, "2026-12-13T10:00:00.000Z");
});

test("keeps local and Rashtriya profiles isolated and respects month-system selection", () => {
  const national = { ...base, observanceId: "national-ekadashi", profileKind: "rashtriya_central_station" as const };
  assert.deepEqual(resolveAstronomicalPanchangObservancesResearch([national], input()).resolved, []);
  assert.deepEqual(resolveAstronomicalPanchangObservancesResearch([base], input({ monthSystem: "purnimanta" })).resolved, []);
});

test("fails closed on invalid starting indexes and out-of-day transitions", () => {
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    startIndexes: { tithi: 31, karana: 20, yoga: 5, nakshatra: 12 },
  })), /start index/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    transitions: [{ ...transitions[0], utcInstant: "2026-12-13T19:00:00.000Z" }],
  })), /inside the local civil day/);
});

test("rejects tithi observance rules that omit paksha", () => {
  const anyPaksha: PanchangObservanceEntry = {
    ...base,
    observanceId: "tithi-any-paksha",
    rule: { kind: "panchang_limb", limb: "tithi", index: 11, observanceMoment: "sunrise" },
  };
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([anyPaksha], input()), /must specify Shukla or Krishna paksha/);
});

test("rejects malformed local dates and missing transition arrays", () => {
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    localDate: "2026-02-30",
  })), /valid ISO calendar date/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    transitions: null,
  })), /transitions must be an array/);
});

test("reports missing observance moments and month systems as unresolved", () => {
  const noSunrise: PanchangObservanceEntry = {
    ...base,
    observanceId: "needs-sunrise",
  };
  const noMonth: PanchangObservanceEntry = {
    ...base,
    observanceId: "needs-purnimanta",
    rule: { kind: "panchang_limb", limb: "tithi", index: 11, paksha: "shukla", observanceMoment: "sunrise", monthSystem: "purnimanta" },
  };
  const result = resolveAstronomicalPanchangObservancesResearch(
    [noSunrise, noMonth],
    input({ moments: {}, monthSystem: "amanta" }),
  );
  assert.deepEqual(result.resolved, []);
  assert.deepEqual(result.unresolved, [
    { observanceId: "needs-sunrise", reason: "required_observance_moment_not_supplied" },
    { observanceId: "needs-purnimanta", reason: "required_month_system_not_supplied_or_mismatched" },
  ]);
});

test("rejects mismatched local civil-day boundaries and unsorted or duplicate transitions", () => {
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    startUtc: "2026-12-13T00:00:00.000Z",
  })), /exactly match/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    transitions: [transitions[1], transitions[0]],
  })), /unique, valid, ordered/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    transitions: [transitions[0], transitions[0]],
  })), /unique, valid, ordered/);
});


test("treats a limb transition as effective at its exact UTC instant", () => {
  const atBoundary: PanchangObservanceEntry = {
    ...base,
    observanceId: "tithi-starts-at-boundary",
    rule: { kind: "panchang_limb", limb: "tithi", index: 12, paksha: "shukla", observanceMoment: "sunrise" },
  };
  const result = resolveAstronomicalPanchangObservancesResearch([atBoundary], input({
    moments: { sunrise: "2026-12-13T10:00:00.000Z" },
  }));
  assert.equal(result.resolved.length, 1);
  assert.equal(result.resolved[0].matchedAtUtc, "2026-12-13T10:00:00.000Z");
});

test("recognizes Krishna Paksha tithi cycle indexes without confusing them with Shukla", () => {
  const krishnaEkadashi: PanchangObservanceEntry = {
    ...base,
    observanceId: "krishna-ekadashi",
    rule: { kind: "panchang_limb", limb: "tithi", index: 11, paksha: "krishna", observanceMoment: "sunrise" },
  };
  const result = resolveAstronomicalPanchangObservancesResearch([krishnaEkadashi], input({
    startIndexes: { tithi: 26, karana: 20, yoga: 5, nakshatra: 12 },
    moments: { sunrise: "2026-12-13T01:00:00.000Z" },
    transitions: [],
  }));
  assert.equal(result.resolved.length, 1);
  assert.equal(result.resolved[0].observanceId, "krishna-ekadashi");
});

test("rejects malformed, unsupported and out-of-day supplied moments even when a rule does not use them", () => {
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    moments: { sunrise: "not-a-timestamp" },
  })), /canonical ISO UTC timestamp/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    moments: { sunrise: "2026-12-13T01:00:00.000Z", moonrise: "2026-12-14T01:00:00.000Z" },
  })), /inside the supplied local civil day/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    moments: { sunrise: "2026-12-13T01:00:00.000Z", dawn: "2026-12-13T00:30:00.000Z" } as never,
  })), /Unsupported observance moment/);
});

test("rejects unsupported profile and month-system runtime values", () => {
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    profileKind: "global" as never,
  })), /supported Panchang profile kind/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    monthSystem: "sidereal" as never,
  })), /Unsupported monthSystem/);
});

test("requires boolean includeNonApproved and an object of starting indexes", () => {
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    includeNonApproved: "false" as never,
  })), /includeNonApproved must be a boolean/);
  assert.throws(() => resolveAstronomicalPanchangObservancesResearch([base], input({
    startIndexes: [] as never,
  })), /startIndexes must be an object/);
});
