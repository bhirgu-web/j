import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculatePanchangLimbBoundaries, calculatePanchangLimbTransitionsBetween } from "./panchang-limb-boundaries";

const MINUTE = 60_000;

function assertNear(actual: number, expected: number, tolerance: number): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance}ms of ${expected} (delta ${actual - expected}ms)`,
  );
}

test("finds Karana transitions on the six-degree elongation grid", () => {
  const anchor = new Date("2024-04-08T00:36:00.000Z");
  const result = calculatePanchangLimbBoundaries("karana", anchor, "Asia/Kolkata");

  // Independent Swiss Ephemeris 2.10.03 Moshier tithi fixture: 348-degree
  // elongation root at 2024-04-07 21:51:43 UTC. Since Karana boundaries are
  // every six degrees, this is also the previous Karana boundary.
  assertNear(
    new Date(result.previous.utcInstant).getTime(),
    new Date("2024-04-07T21:51:43.000Z").getTime(),
    5 * MINUTE,
  );
  assert.equal(result.previous.boundaryDegrees, 348);
  assert.equal(result.previous.beginsOrdinal, 59);
  assert.equal(result.segmentOrdinalAtInstant, 59);
  assert.equal(result.segmentNameAtInstant, "Chatushpada");
  assert.equal(result.next.boundaryDegrees, 354);
  assert.equal(result.next.beginsOrdinal, 60);
  assert.ok(new Date(result.previous.utcInstant) <= anchor);
  assert.ok(new Date(result.next.utcInstant) > anchor);
  assert.ok(result.durationMinutes > 0 && result.durationMinutes < 48 * 60);
  assert.match(result.previous.localDateTime, /GMT\+5:30$/);
  assert.match(result.next.localDateTime, /GMT\+5:30$/);
});

test("returns adjacent Yoga and Nakshatra boundaries with valid segment ordinals", () => {
  const anchor = new Date("2025-01-15T06:30:00.000Z");

  for (const limb of ["yoga", "nakshatra"] as const) {
    const result = calculatePanchangLimbBoundaries(limb, anchor, "Asia/Kolkata");
    assert.equal(result.algorithm, "panchang-limb-angular-bisection-v1");
    assert.equal(result.limb, limb);
    assert.ok(result.segmentOrdinalAtInstant >= 1 && result.segmentOrdinalAtInstant <= 27);
    assert.ok(result.previous.beginsOrdinal >= 1 && result.previous.beginsOrdinal <= 27);
    assert.ok(result.next.beginsOrdinal >= 1 && result.next.beginsOrdinal <= 27);
    assert.ok(Number.isFinite(result.previous.boundaryDegrees));
    assert.ok(Number.isFinite(result.next.boundaryDegrees));
    assert.ok(new Date(result.previous.utcInstant) <= anchor);
    assert.ok(new Date(result.next.utcInstant) > anchor);
    assert.ok(result.durationMinutes > 0 && result.durationMinutes < 48 * 60);
    assert.match(result.previous.localDateTime, /GMT\+5:30$/);
    assert.match(result.next.localDateTime, /GMT\+5:30$/);

    // Independent Swiss Ephemeris 2.10.03 Moshier roots at this anchor,
    // using the exact project linearized Lahiri formula for sidereal limbs.
    // The five-minute envelope allows for cross-engine ephemeris differences.
    const expected = limb === "yoga"
      ? {
          previous: "2025-01-14T21:28:12.598Z",
          next: "2025-01-15T20:16:23.962Z",
          previousDegrees: 360 / 27,
          nextDegrees: 2 * (360 / 27),
        }
      : {
          previous: "2025-01-15T04:58:06.884Z",
          next: "2025-01-16T05:46:38.715Z",
          previousDegrees: 8 * (360 / 27),
          nextDegrees: 9 * (360 / 27),
        };
    assertNear(
      new Date(result.previous.utcInstant).getTime(),
      new Date(expected.previous).getTime(),
      5 * MINUTE,
    );
    assertNear(
      new Date(result.next.utcInstant).getTime(),
      new Date(expected.next).getTime(),
      5 * MINUTE,
    );
    assertNear(result.previous.boundaryDegrees, expected.previousDegrees, 1e-9);
    assertNear(result.next.boundaryDegrees, expected.nextDegrees, 1e-9);
  }
});

test("rejects invalid limb, instant and timezone", () => {
  const anchor = new Date("2025-01-15T06:30:00.000Z");
  assert.throws(
    () => calculatePanchangLimbBoundaries("unsupported" as never, anchor, "Asia/Kolkata"),
    /Unsupported Panchang limb/,
  );
  assert.throws(
    () => calculatePanchangLimbBoundaries("karana", new Date(Number.NaN), "Asia/Kolkata"),
    /valid UTC instant/,
  );
  assert.throws(
    () => calculatePanchangLimbBoundaries("yoga", anchor, "Not/A_Timezone"),
  );
});


test("enumerates ordered transitions across a two-day interval", () => {
  const start = new Date("2024-04-07T00:00:00.000Z");
  const end = new Date("2024-04-09T00:00:00.000Z");

  for (const limb of ["karana", "yoga", "nakshatra"] as const) {
    const result = calculatePanchangLimbTransitionsBetween(limb, start, end, "Asia/Kolkata");
    assert.equal(result.startUtc, start.toISOString());
    assert.equal(result.endUtc, end.toISOString());
    assert.ok(result.transitions.length >= 1);
    assert.ok(result.transitions.length <= 20);

    let previousInstant = start.getTime();
    for (const transition of result.transitions) {
      const boundary = new Date(transition.utcInstant).getTime();
      assert.ok(boundary > previousInstant && boundary < end.getTime());
      assert.notEqual(transition.fromOrdinal, transition.toOrdinal);
      assert.ok(transition.fromName.length > 0 && transition.toName.length > 0);
      previousInstant = boundary;
    }
    assert.ok(result.initialOrdinal >= 1);
    assert.ok(result.finalOrdinal >= 1);
  }
});

test("rejects invalid sunrise-to-sunrise sequence intervals", () => {
  const start = new Date("2024-04-07T00:00:00.000Z");
  assert.throws(
    () => calculatePanchangLimbTransitionsBetween("karana", start, start, "Asia/Kolkata"),
    /interval must be greater than zero/,
  );
  assert.throws(
    () => calculatePanchangLimbTransitionsBetween(
      "karana",
      start,
      new Date("2024-04-10T00:00:00.000Z"),
      "Asia/Kolkata",
    ),
    /no longer than 48 hours/,
  );
});

test("handles the Karana 0/360-degree wrap and re-evaluates exact boundary instants", () => {
  // Independent Swiss Ephemeris Moshier root for the Amavasya 0-degree
  // elongation crossing on 2024-10-02. The runtime may differ slightly, so
  // the assertion checks the wrapped boundary rather than asserting its time.
  const anchor = new Date("2024-10-02T18:49:17.000Z");
  const result = calculatePanchangLimbBoundaries("karana", anchor, "UTC");
  const wrapped = [result.previous, result.next].find((boundary) => boundary.boundaryDegrees === 0);
  assert.ok(wrapped, "expected one adjacent Karana boundary at the 0/360-degree wrap");

  // The returned root is rounded to the nearest second. Re-running at that
  // instant must still identify the same transition as one of its neighbours,
  // regardless of which side the rounded instant falls on.
  const atBoundary = calculatePanchangLimbBoundaries(
    "karana",
    new Date(wrapped.utcInstant),
    "UTC",
  );
  const originalMs = new Date(wrapped.utcInstant).getTime();
  const adjacentMs = [
    new Date(atBoundary.previous.utcInstant).getTime(),
    new Date(atBoundary.next.utcInstant).getTime(),
  ];
  assert.ok(
    adjacentMs.some((value) => Math.abs(value - originalMs) <= 2_000),
    "re-evaluation should retain the same boundary within two seconds",
  );
  assert.ok(
    atBoundary.previous.boundaryDegrees === 0 || atBoundary.next.boundaryDegrees === 0,
    "the wrapped boundary should remain adjacent on either side of the rounded root",
  );
  assert.ok(atBoundary.durationMinutes > 0 && atBoundary.durationMinutes < 48 * 60);
});

test("keeps exact-boundary results ordered for Yoga and Nakshatra", () => {
  const anchor = new Date("2025-01-15T06:30:00.000Z");
  for (const limb of ["yoga", "nakshatra"] as const) {
    const first = calculatePanchangLimbBoundaries(limb, anchor, "UTC");
    for (const boundary of [first.previous, first.next]) {
      const instant = new Date(boundary.utcInstant);
      const repeated = calculatePanchangLimbBoundaries(limb, instant, "UTC");
      const root = instant.getTime();
      const neighbours = [
        new Date(repeated.previous.utcInstant).getTime(),
        new Date(repeated.next.utcInstant).getTime(),
      ];
      assert.ok(
        neighbours.some((value) => Math.abs(value - root) <= 2_000),
        `${limb} should retain a boundary when queried at its rounded root`,
      );
      assert.ok(repeated.previous.utcInstant <= repeated.next.utcInstant);
    }
  }
});

test("matches independent multi-date Yoga and Nakshatra transition roots", () => {
  const fixtures = [
    {
      limb: "yoga" as const,
      anchor: "2024-04-08T00:36:00.000Z",
      previous: "2024-04-07T16:47:03.000Z",
      next: "2024-04-08T12:44:00.000Z",
      previousDegrees: 25 * (360 / 27),
      nextDegrees: 26 * (360 / 27),
    },
    {
      limb: "yoga" as const,
      anchor: "2024-10-02T00:30:00.000Z",
      previous: "2024-10-01T20:47:32.000Z",
      next: "2024-10-02T21:51:10.000Z",
      previousDegrees: 24 * (360 / 27),
      nextDegrees: 25 * (360 / 27),
    },
    {
      limb: "yoga" as const,
      anchor: "2025-03-14T00:30:00.000Z",
      previous: "2025-03-13T07:32:40.000Z",
      next: "2025-03-14T07:53:28.000Z",
      previousDegrees: 8 * (360 / 27),
      nextDegrees: 9 * (360 / 27),
    },
    {
      limb: "yoga" as const,
      anchor: "2026-06-21T12:00:00.000Z",
      previous: "2026-06-21T05:51:06.000Z",
      next: "2026-06-22T05:00:42.000Z",
      previousDegrees: 16 * (360 / 27),
      nextDegrees: 17 * (360 / 27),
    },
    {
      limb: "nakshatra" as const,
      anchor: "2024-04-08T00:36:00.000Z",
      previous: "2024-04-07T07:28:39.000Z",
      next: "2024-04-08T04:42:54.000Z",
      previousDegrees: 25 * (360 / 27),
      nextDegrees: 26 * (360 / 27),
    },
    {
      limb: "nakshatra" as const,
      anchor: "2024-10-02T00:30:00.000Z",
      previous: "2024-10-01T03:46:15.000Z",
      next: "2024-10-02T06:53:01.000Z",
      previousDegrees: 11 * (360 / 27),
      nextDegrees: 12 * (360 / 27),
    },
    {
      limb: "nakshatra" as const,
      anchor: "2025-03-14T00:30:00.000Z",
      previous: "2025-03-12T22:35:39.000Z",
      next: "2025-03-14T00:49:38.000Z",
      previousDegrees: 10 * (360 / 27),
      nextDegrees: 11 * (360 / 27),
    },
    {
      limb: "nakshatra" as const,
      anchor: "2026-06-21T12:00:00.000Z",
      previous: "2026-06-21T04:01:20.000Z",
      next: "2026-06-22T04:52:16.000Z",
      previousDegrees: 11 * (360 / 27),
      nextDegrees: 12 * (360 / 27),
    },
  ];

  // Independent roots computed with Swiss Ephemeris 2.10.03 Moshier and
  // SciPy brentq, using the exact project linearized Lahiri formula with TT.
  // The five-minute envelope is a cross-engine comparison gate, not a
  // precision certification of the Astronomy Engine runtime.
  for (const fixture of fixtures) {
    const result = calculatePanchangLimbBoundaries(
      fixture.limb,
      new Date(fixture.anchor),
      "UTC",
    );
    assertNear(
      new Date(result.previous.utcInstant).getTime(),
      new Date(fixture.previous).getTime(),
      5 * MINUTE,
    );
    assertNear(
      new Date(result.next.utcInstant).getTime(),
      new Date(fixture.next).getTime(),
      5 * MINUTE,
    );
    assertNear(result.previous.boundaryDegrees, fixture.previousDegrees, 1e-9);
    assertNear(result.next.boundaryDegrees, fixture.nextDegrees, 1e-9);
  }
});



test("matches official IMD PAC 11 December 2026 limb transition times at the central station", () => {
  // PAC central station sunrise is approximately 06:31 IST (01:01 UTC).
  // IMD publishes Ganda until 10:18, Kaulava until 11:24, Purvashadha
  // until 27:05, then Taitila until 24:45 IST.
  const sunrise = new Date("2026-12-11T01:00:54.000Z");
  const nextSunrise = new Date("2026-12-12T01:01:00.000Z");
  const tolerance = 5 * MINUTE;

  const karana = calculatePanchangLimbTransitionsBetween(
    "karana",
    sunrise,
    nextSunrise,
    "Asia/Kolkata",
  );
  assert.equal(karana.initialName, "Kaulava");
  assert.equal(karana.transitions.length, 2);
  assert.equal(karana.transitions[0].fromName, "Kaulava");
  assert.equal(karana.transitions[0].toName, "Taitila");
  assertNear(
    new Date(karana.transitions[0].utcInstant).getTime(),
    new Date("2026-12-11T05:53:28.000Z").getTime(),
    tolerance,
  );
  assert.equal(karana.transitions[1].fromName, "Taitila");
  assertNear(
    new Date(karana.transitions[1].utcInstant).getTime(),
    new Date("2026-12-11T19:14:48.000Z").getTime(),
    tolerance,
  );

  const yoga = calculatePanchangLimbBoundaries("yoga", sunrise, "Asia/Kolkata");
  assert.equal(yoga.segmentNameAtInstant, "Ganda");
  assertNear(
    new Date(yoga.next.utcInstant).getTime(),
    new Date("2026-12-11T04:48:28.000Z").getTime(),
    tolerance,
  );

  const nakshatra = calculatePanchangLimbBoundaries("nakshatra", sunrise, "Asia/Kolkata");
  assertNear(
    new Date(nakshatra.next.utcInstant).getTime(),
    new Date("2026-12-11T21:34:37.000Z").getTime(),
    tolerance,
  );
});

test("matches official IMD PAC 12 December 2026 sunrise-day limb transitions", () => {
  // Official IMD/PAC 12 Dec 2026: Vriddhi ends 11:17 IST, Gara (engine's
  // canonical name: Garaja) ends 14:07 IST then Vanij (Vanija) ends 27:28 IST,
  // and Uttara Ashadha ends 30:12 IST. Independent roots: Swiss Ephemeris
  // 2.10.03 Moshier
  // with the exact project linearized mean-Lahiri formula.
  const sunrise = new Date("2026-12-12T01:02:34.000Z");
  const nextSunrise = new Date("2026-12-13T01:03:11.000Z");
  const tolerance = 5 * MINUTE;

  const karana = calculatePanchangLimbTransitionsBetween(
    "karana", sunrise, nextSunrise, "Asia/Kolkata",
  );
  assert.equal(karana.initialName, "Garaja");
  assert.equal(karana.transitions.length, 2);
  assert.equal(karana.transitions[0].fromName, "Garaja");
  assert.equal(karana.transitions[0].toName, "Vanija");
  assertNear(
    Date.parse(karana.transitions[0].utcInstant),
    Date.parse("2026-12-12T08:36:49.000Z"),
    tolerance,
  );
  assert.equal(karana.transitions[1].fromName, "Vanija");
  assert.equal(karana.transitions[1].toName, "Vishti");
  assertNear(
    Date.parse(karana.transitions[1].utcInstant),
    Date.parse("2026-12-12T21:58:21.000Z"),
    tolerance,
  );

  const yoga = calculatePanchangLimbTransitionsBetween(
    "yoga", sunrise, nextSunrise, "Asia/Kolkata",
  );
  assert.equal(yoga.initialName, "Vriddhi");
  assert.equal(yoga.transitions.length, 1);
  assert.equal(yoga.transitions[0].toName, "Dhruva");
  assertNear(
    Date.parse(yoga.transitions[0].utcInstant),
    Date.parse("2026-12-12T05:46:28.000Z"),
    tolerance,
  );

  const nakshatra = calculatePanchangLimbTransitionsBetween(
    "nakshatra", sunrise, nextSunrise, "Asia/Kolkata",
  );
  assert.equal(nakshatra.initialName, "Uttara Ashadha");
  assert.equal(nakshatra.transitions.length, 1);
  assert.equal(nakshatra.transitions[0].toName, "Shravana");
  assertNear(
    Date.parse(nakshatra.transitions[0].utcInstant),
    Date.parse("2026-12-13T00:42:09.000Z"),
    tolerance,
  );
});

test("matches official IMD PAC 13 December 2026 central-station Panchang transitions", () => {
  // PAC publishes Chaturthi to 16:48, Dhruva Yoga to 12:15,
  // Sravana throughout 13 Dec, and Vishti Karana to 16:48.
  // Independent Swiss Ephemeris 2.10.03 Moshier roots (UTC):
  // tithi/karana 11:18:07.599, yoga 06:44:53.185,
  // nakshatra 14 Dec 03:42:28.495.
  const sunrise = new Date("2026-12-13T01:01:53.000Z");
  const tolerance = 5 * MINUTE;

  const karana = calculatePanchangLimbBoundaries("karana", sunrise, "Asia/Kolkata");
  assert.equal(karana.segmentNameAtInstant, "Vishti");
  assertNear(
    new Date(karana.next.utcInstant).getTime(),
    new Date("2026-12-13T11:18:07.599Z").getTime(),
    tolerance,
  );

  const yoga = calculatePanchangLimbBoundaries("yoga", sunrise, "Asia/Kolkata");
  assert.equal(yoga.segmentNameAtInstant, "Dhruva");
  assertNear(
    new Date(yoga.next.utcInstant).getTime(),
    new Date("2026-12-13T06:44:53.185Z").getTime(),
    tolerance,
  );

  const nakshatra = calculatePanchangLimbBoundaries("nakshatra", sunrise, "Asia/Kolkata");
  // IMD transliterates this as "Sravana"; the engine uses canonical "Shravana".
  assert.equal(nakshatra.segmentNameAtInstant, "Shravana");
  assertNear(
    new Date(nakshatra.next.utcInstant).getTime(),
    new Date("2026-12-14T03:42:28.495Z").getTime(),
    tolerance,
  );
});

test("uses half-open sunrise-day intervals: a boundary at start is initial state and at end is excluded", () => {
  const anchor = new Date("2025-01-15T06:30:00.000Z");
  for (const limb of ["karana", "yoga", "nakshatra"] as const) {
    const adjacent = calculatePanchangLimbBoundaries(limb, anchor, "Asia/Kolkata");
    const boundary = new Date(adjacent.next.utcInstant);

    const endingAtBoundary = calculatePanchangLimbTransitionsBetween(
      limb, anchor, boundary, "Asia/Kolkata",
    );
    assert.ok(
      endingAtBoundary.transitions.every((item) => Date.parse(item.utcInstant) < boundary.getTime()),
      `${limb}: transition exactly at interval end must be excluded`,
    );

    const startingAtBoundary = calculatePanchangLimbTransitionsBetween(
      limb,
      boundary,
      new Date(boundary.getTime() + 24 * 60 * MINUTE),
      "Asia/Kolkata",
    );
    assert.ok(
      startingAtBoundary.transitions.every((item) => Date.parse(item.utcInstant) > boundary.getTime()),
      `${limb}: transition exactly at interval start must be represented only by initial state`,
    );
  }
});

