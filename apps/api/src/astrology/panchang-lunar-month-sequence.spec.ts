import { test } from "node:test";
import assert from "node:assert/strict";
import { validateLunarMonthSequence } from "./panchang-lunar-month-sequence";

test("validates a sequence containing an Adhika lunation, a Kshaya candidate, and its successor", () => {
  const result = validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-03-02T00:00:00.000Z", solarRashiIndex: 2 },
      { utcInstant: "2026-04-01T00:00:00.000Z", solarRashiIndex: 3 },
    ],
    solarIngresses: [
      { utcInstant: "2026-02-10T00:00:00.000Z", rashiIndex: 1 },
      { utcInstant: "2026-02-25T00:00:00.000Z", rashiIndex: 2 },
      { utcInstant: "2026-03-15T00:00:00.000Z", rashiIndex: 3 },
    ],
  });

  assert.deepEqual(result.map((interval) => interval.kind), ["adhika", "kshaya_candidate", "regular"]);
  assert.deepEqual(result[1].ingressRashiIndices, [1, 2]);
  assert.equal(result[2].solarRashiAtStart, 2);
});

test("assigns an ingress exactly at new moon to the interval that starts there", () => {
  const result = validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 1 },
      { utcInstant: "2026-03-02T00:00:00.000Z", solarRashiIndex: 1 },
    ],
    solarIngresses: [
      { utcInstant: "2026-01-31T00:00:00.000Z", rashiIndex: 1 },
    ],
  });
  assert.equal(result[0].solarIngressCount, 0);
  assert.equal(result[1].solarIngressCount, 1);
  assert.equal(result[1].ingressRashiIndices[0], 1);
});

test("rejects a boundary solar sign inconsistent with the complete ingress sequence", () => {
  assert.throws(() => validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 1 },
    ],
    solarIngresses: [],
  }), /does not match/);
});

test("rejects an impossible first ingress relative to the initial new-moon sign", () => {
  assert.throws(() => validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 1 },
    ],
    solarIngresses: [
      { utcInstant: "2026-01-15T00:00:00.000Z", rashiIndex: 2 },
    ],
  }), /first ingress/);
});

test("rejects unsorted or non-consecutive solar ingresses", () => {
  assert.throws(() => validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 2 },
    ],
    solarIngresses: [
      { utcInstant: "2026-01-20T00:00:00.000Z", rashiIndex: 1 },
      { utcInstant: "2026-01-10T00:00:00.000Z", rashiIndex: 2 },
    ],
  }), /strictly ordered/);
});

test("requires consecutive new-moon intervals within the supported duration range", () => {
  assert.throws(() => validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-10T00:00:00.000Z", solarRashiIndex: 0 },
    ],
    solarIngresses: [],
  }), /between 20 and 35 days/);
});


test("classifies the 1983-01-14 to 1983-02-13 research Kshaya candidate sequence", () => {
  // Published minute-resolution Lahiri ingress times; research regression only.
  // These values are not a release-certified ephemeris root fixture.
  const result = validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "1983-01-14T05:08:00.000Z", solarRashiIndex: 8 },
      { utcInstant: "1983-02-13T00:32:00.000Z", solarRashiIndex: 10 },
    ],
    solarIngresses: [
      { utcInstant: "1983-01-14T08:51:00.000Z", rashiIndex: 9 },
      { utcInstant: "1983-02-12T21:51:00.000Z", rashiIndex: 10 },
    ],
  });

  assert.equal(result.length, 1);
  assert.equal(result[0].solarRashiAtStart, 8);
  assert.equal(result[0].solarIngressCount, 2);
  assert.deepEqual(result[0].ingressRashiIndices, [9, 10]);
  assert.equal(result[0].kind, "kshaya_candidate");
});


test("rejects impossible calendar dates instead of accepting JavaScript date normalization", () => {
  assert.throws(() => validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-02-30T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-03-31T00:00:00.000Z", solarRashiIndex: 1 },
    ],
    solarIngresses: [],
  }), /valid UTC instant/);

  assert.throws(() => validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 1 },
    ],
    solarIngresses: [
      { utcInstant: "2026-01-32T00:00:00.000Z", rashiIndex: 1 },
    ],
  }), /valid UTC instant/);
});

test("keeps half-open lunation intervals disjoint at an ingress/new-moon coincidence", () => {
  const result = validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 1 },
      { utcInstant: "2026-03-02T00:00:00.000Z", solarRashiIndex: 2 },
    ],
    solarIngresses: [
      { utcInstant: "2026-01-31T00:00:00.000Z", rashiIndex: 1 },
      { utcInstant: "2026-02-15T00:00:00.000Z", rashiIndex: 2 },
    ],
  });

  assert.deepEqual(result.map((interval) => interval.solarIngressCount), [0, 2]);
  assert.deepEqual(result.map((interval) => interval.kind), ["regular", "kshaya_candidate"]);
  assert.equal(result[0].endUtc, result[1].startUtc);
});

test("rejects duplicate ingress instants even when their rashi indices differ", () => {
  assert.throws(() => validateLunarMonthSequence({
    newMoons: [
      { utcInstant: "2026-01-01T00:00:00.000Z", solarRashiIndex: 0 },
      { utcInstant: "2026-01-31T00:00:00.000Z", solarRashiIndex: 2 },
    ],
    solarIngresses: [
      { utcInstant: "2026-01-10T00:00:00.000Z", rashiIndex: 1 },
      { utcInstant: "2026-01-10T00:00:00.000Z", rashiIndex: 2 },
    ],
  }), /strictly ordered/);
});
