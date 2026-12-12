import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateTithiBoundaries, calculateTithiTransitionsBetween } from "./panchang-tithi-boundaries";

const MINUTE = 60_000;

function assertNear(actual: number, expected: number, tolerance: number): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance}ms of ${expected} (delta ${actual - expected}ms)`,
  );
}

test("finds Amavasya boundaries across the 360/0-degree wrap", () => {
  // Independent reference: Swiss Ephemeris 2.10.03, calc_ut with default
  // flags (Moshier fallback), geocentric apparent tropical Moon-Sun longitude.
  // Roots are the 348-degree and 360-degree elongation crossings.
  const result = calculateTithiBoundaries(
    new Date("2024-04-08T00:36:00.000Z"),
    "Asia/Kolkata",
  );

  assertNear(
    new Date(result.tithiStart.utcInstant).getTime(),
    new Date("2024-04-07T21:51:44.000Z").getTime(),
    5 * MINUTE,
  );
  assertNear(
    new Date(result.tithiEnd.utcInstant).getTime(),
    new Date("2024-04-08T18:20:55.000Z").getTime(),
    5 * MINUTE,
  );
  assert.equal(result.tithiStart.boundaryElongationDegrees, 348);
  assert.equal(result.tithiEnd.boundaryElongationDegrees, 0);
  assert.match(result.tithiStart.localDateTime, /^2024-04-08 03:2/);
  assert.match(result.tithiEnd.localDateTime, /^2024-04-08 23:5/);
  assert.match(result.tithiStart.localDateTime, /GMT\+5:30$/);
  assert.match(result.tithiEnd.localDateTime, /GMT\+5:30$/);

  const dstFold = calculateTithiBoundaries(
    new Date("2020-11-01T06:30:00.000Z"),
    "America/New_York",
  );
  assert.match(dstFold.tithiStart.localDateTime, /GMT-0?[45]$/);
  assert.match(dstFold.tithiEnd.localDateTime, /GMT-0?[45]$/);
  assert.ok(result.durationMinutes > 20 * 60 && result.durationMinutes < 22 * 60);
});

test("rejects invalid instants and timezones", () => {
  assert.throws(
    () => calculateTithiBoundaries(new Date(Number.NaN), "Asia/Kolkata"),
    /valid UTC instant/,
  );
  assert.throws(
    () => calculateTithiBoundaries(new Date("2024-04-08T00:36:00.000Z"), "Not/A_Timezone"),
  );
});


test("matches independent Swiss Ephemeris Moshier tithi boundary references across lunar phases", () => {
  // Reference roots independently solved with Swiss Ephemeris 2.10.03,
  // Moshier fallback, geocentric apparent tropical Moon-Sun elongation.
  // The test uses a five-minute cross-engine envelope; it is not a precision
  // certification of Astronomy Engine or a regional Panchang convention.
  const fixtures = [
    {
      anchor: "2024-03-10T11:00:00.000Z",
      start: "2024-03-10T09:00:26.000Z",
      end: "2024-03-11T05:15:29.000Z",
      startDegrees: 0,
      endDegrees: 12,
    },
    {
      anchor: "2024-12-20T18:40:00.000Z",
      start: "2024-12-20T05:19:22.000Z",
      end: "2024-12-21T06:51:46.000Z",
      startDegrees: 240,
      endDegrees: 252,
    },
    {
      anchor: "2024-10-02T00:30:00.000Z",
      start: "2024-10-01T16:09:49.000Z",
      end: "2024-10-02T18:49:17.000Z",
      startDegrees: 348,
      endDegrees: 0,
    },
    {
      anchor: "2025-03-14T00:30:00.000Z",
      start: "2025-03-13T05:06:24.000Z",
      end: "2025-03-14T06:54:41.000Z",
      startDegrees: 168,
      endDegrees: 180,
    },
    {
      anchor: "2025-01-15T06:30:00.000Z",
      start: "2025-01-14T21:51:41.000Z",
      end: "2025-01-15T21:53:43.000Z",
      startDegrees: 192,
      endDegrees: 204,
    },
    {
      anchor: "2026-06-21T12:00:00.000Z",
      start: "2026-06-21T09:51:08.000Z",
      end: "2026-06-22T10:10:28.000Z",
      startDegrees: 84,
      endDegrees: 96,
    },
  ] as const;

  for (const fixture of fixtures) {
    const result = calculateTithiBoundaries(new Date(fixture.anchor), "UTC");
    assertNear(
      new Date(result.tithiStart.utcInstant).getTime(),
      new Date(fixture.start).getTime(),
      5 * MINUTE,
    );
    assertNear(
      new Date(result.tithiEnd.utcInstant).getTime(),
      new Date(fixture.end).getTime(),
      5 * MINUTE,
    );
    assert.equal(result.tithiStart.boundaryElongationDegrees, fixture.startDegrees);
    assert.equal(result.tithiEnd.boundaryElongationDegrees, fixture.endDegrees);
    assert.ok(result.durationMinutes > 0 && result.durationMinutes < 48 * 60);
  }
});


test("enumerates the IMD PAC 11 December 2026 sunrise-day tithi transition", () => {
  const sequence = calculateTithiTransitionsBetween(
    new Date("2026-12-11T01:00:54.000Z"),
    new Date("2026-12-12T01:01:00.000Z"),
    "Asia/Kolkata",
  );
  assert.equal(sequence.initial.paksha, "Shukla");
  assert.equal(sequence.initial.name, "Dvitiya");
  assert.equal(sequence.transitions.length, 1);
  assert.equal(sequence.transitions[0].fromName, "Dvitiya");
  assert.equal(sequence.transitions[0].toName, "Tritiya");
  assertNear(
    new Date(sequence.transitions[0].utcInstant).getTime(),
    new Date("2026-12-11T05:53:28.000Z").getTime(),
    5 * MINUTE,
  );
  assert.equal(sequence.final.name, "Tritiya");
});

test("matches official IMD PAC 12 December 2026 sunrise-day Tithi transition", () => {
  // Official IMD/PAC 12 Dec 2026: Shukla Tritiya ends at 14:07 IST.
  // Independent Swiss Ephemeris 2.10.03 Moshier root using geocentric
  // apparent tropical Moon-Sun elongation: 08:36:49 UTC.
  const sequence = calculateTithiTransitionsBetween(
    new Date("2026-12-12T01:02:34.000Z"),
    new Date("2026-12-13T01:03:11.000Z"),
    "Asia/Kolkata",
  );
  assert.equal(sequence.initial.paksha, "Shukla");
  assert.equal(sequence.initial.name, "Tritiya");
  assert.equal(sequence.transitions.length, 1);
  assert.equal(sequence.transitions[0].fromName, "Tritiya");
  assert.equal(sequence.transitions[0].toName, "Chaturthi");
  assertNear(
    Date.parse(sequence.transitions[0].utcInstant),
    Date.parse("2026-12-12T08:36:49.000Z"),
    5 * MINUTE,
  );
  assert.equal(sequence.final.name, "Chaturthi");
});

test("enumerates the IMD PAC 13 December 2026 central-station Tithi transition", () => {
  const sequence = calculateTithiTransitionsBetween(
    new Date("2026-12-13T01:01:53.000Z"),
    new Date("2026-12-14T01:02:29.000Z"),
    "Asia/Kolkata",
  );
  assert.equal(sequence.initial.paksha, "Shukla");
  assert.equal(sequence.initial.name, "Chaturthi");
  assert.equal(sequence.transitions.length, 1);
  assert.equal(sequence.transitions[0].fromName, "Chaturthi");
  assert.equal(sequence.transitions[0].toName, "Panchami");
  assertNear(
    new Date(sequence.transitions[0].utcInstant).getTime(),
    new Date("2026-12-13T11:18:07.599Z").getTime(),
    5 * MINUTE,
  );
  assert.equal(sequence.final.name, "Panchami");
});
