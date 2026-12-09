import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariMahadashaPreview } from "./vimshottari-dasha";

const birthUtc = "2000-01-01T12:00:00.000Z";
const nakshatraSpan = 360 / 27;

test("starts Ashwini birth in Ketu Mahadasha with full seven-year balance at its first instant", () => {
  const result = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: 0,
  });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.nakshatraIndex, 1);
  assert.equal(result.startingLord, "Ketu");
  assert.ok(Math.abs(result.balanceAtBirthDays - 7 * 365.25) < 1e-8);
  assert.deepEqual(
    result.periods.map((period) => period.lord),
    ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"],
  );
  assert.equal(result.periods.length, 9);
});

test("calculates remaining birth balance from Moon progress within its Nakshatra", () => {
  const result = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: nakshatraSpan / 2,
  });
  assert.equal(result.startingLord, "Ketu");
  assert.ok(Math.abs(result.nakshatraProgress - 0.5) < 1e-12);
  assert.ok(Math.abs(result.balanceAtBirthDays - 3.5 * 365.25) < 1e-5);
  assert.ok(Math.abs(result.periods[0].durationDays - result.balanceAtBirthDays) < 1e-8);
  assert.equal(result.periods[0].startUtc, birthUtc);
});

test("assigns the next Nakshatra lord at exact boundaries and wraps longitude", () => {
  const bharani = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: nakshatraSpan,
  });
  assert.equal(bharani.nakshatraIndex, 2);
  assert.equal(bharani.startingLord, "Venus");
  assert.ok(Math.abs(bharani.balanceAtBirthDays - 20 * 365.25) < 1e-5);

  const wrapped = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: 360,
  });
  assert.equal(wrapped.nakshatraIndex, 1);
  assert.equal(wrapped.startingLord, "Ketu");

  const negative = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: -1,
  });
  assert.equal(negative.nakshatraIndex, 27);
  assert.equal(negative.startingLord, "Mercury");
});

test("Mahadasha periods are contiguous and use the declared 365.25-day year", () => {
  const result = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: 123.456,
  });
  for (let index = 0; index < result.periods.length; index++) {
    const period = result.periods[index];
    assert.ok(new Date(period.endUtc) > new Date(period.startUtc));
    assert.ok(Math.abs(
      (new Date(period.endUtc).getTime() - new Date(period.startUtc).getTime()) / 86400000 -
      period.durationDays
    ) < 1e-5);
    if (index > 0) assert.equal(period.startUtc, result.periods[index - 1].endUtc);
  }
  assert.equal(result.periods[0].balanceAtBirthDays, result.balanceAtBirthDays);
  assert.ok(result.limitations.some((item) => item.includes("Antardasha")));
});


test("exposes full theoretical boundaries while clipping the first period at birth", () => {
  const result = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: nakshatraSpan / 2,
  });
  const first = result.periods[0];
  const theoreticalDays =
    (new Date(first.theoreticalEndUtc).getTime() -
      new Date(first.theoreticalStartUtc).getTime()) / 86400000;

  assert.equal(first.startUtc, birthUtc);
  assert.equal(first.theoreticalEndUtc, first.endUtc);
  assert.ok(new Date(first.theoreticalStartUtc) < new Date(birthUtc));
  assert.ok(Math.abs(theoreticalDays - first.fullYears * 365.25) < 1e-5);
  assert.ok(Math.abs(first.elapsedBeforeBirthDays - 3.5 * 365.25) < 1e-5);
  assert.ok(Math.abs(first.durationDays - result.balanceAtBirthDays) < 1e-5);

  for (const period of result.periods.slice(1)) {
    const fullDays =
      (new Date(period.theoreticalEndUtc).getTime() -
        new Date(period.theoreticalStartUtc).getTime()) / 86400000;
    assert.equal(period.startUtc, period.theoreticalStartUtc);
    assert.equal(period.endUtc, period.theoreticalEndUtc);
    assert.equal(period.elapsedBeforeBirthDays, 0);
    assert.ok(Math.abs(fullDays - period.fullYears * 365.25) < 1e-5);
  }
});

test("rejects invalid birth timestamps and Moon longitudes", () => {
  assert.throws(() => calculateVimshottariMahadashaPreview({
    birthUtc: "not-a-date",
    siderealMoonLongitudeDegrees: 0,
  }), /ISO-8601/);
  assert.throws(() => calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: Number.NaN,
  }), /finite/);
});


test("matches the published Punarvasu birth-balance arithmetic under a 360-day year", () => {
  // Sanatan Veda's worked example: Moon at Gemini 23°56′, i.e. 236′
  // into Punarvasu (800′ total); Jupiter is the Nakshatra lord (16 years).
  const result = calculateVimshottariMahadashaPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: 60 + 23 + 56 / 60,
    yearLengthDays: 360,
  });

  assert.equal(result.nakshatraIndex, 7);
  assert.equal(result.startingLord, "Jupiter");
  assert.equal(result.yearLengthDays, 360);
  assert.ok(Math.abs(result.nakshatraProgress - 236 / 800) < 1e-12);
  // Remaining fraction = (800 - 236) / 800 = 0.705.
  // 16 × 0.705 = 11.28 years; 11.28 × 360 = 4,060.8 days.
  assert.ok(Math.abs(result.balanceAtBirthDays - 4_060.8) < 1e-7);
  assert.ok(Math.abs(result.periods[0].elapsedBeforeBirthDays - 1_699.2) < 1e-7);
});


test("keeps birth balance and the next Mahadasha boundary consistent for every year convention", () => {
  const moonLongitude = 60 + 23 + 56 / 60;
  const progress = 236 / 800;
  for (const yearLengthDays of [360, 365.25, 365.2425, 365.25636] as const) {
    const result = calculateVimshottariMahadashaPreview({
      birthUtc,
      siderealMoonLongitudeDegrees: moonLongitude,
      yearLengthDays,
    });
    const first = result.periods[0];
    const fullJupiterDays = 16 * yearLengthDays;
    const expectedElapsedDays = fullJupiterDays * progress;
    const expectedBalanceDays = fullJupiterDays - expectedElapsedDays;

    assert.equal(result.startingLord, "Jupiter");
    assert.equal(result.yearLengthDays, yearLengthDays);
    assert.ok(Math.abs(first.elapsedBeforeBirthDays - expectedElapsedDays) < 1e-7);
    assert.ok(Math.abs(result.balanceAtBirthDays - expectedBalanceDays) < 1e-7);
    assert.ok(Math.abs(first.durationDays - expectedBalanceDays) < 1e-7);
    assert.equal(first.startUtc, birthUtc);
    assert.equal(first.endUtc, first.theoreticalEndUtc);

    const theoreticalDays =
      (Date.parse(first.theoreticalEndUtc) - Date.parse(first.theoreticalStartUtc)) / 86_400_000;
    assert.ok(Math.abs(theoreticalDays - fullJupiterDays) < 0.00002);
    assert.equal(result.periods[1].theoreticalStartUtc, first.theoreticalEndUtc);
    assert.equal(result.periods[1].startUtc, first.endUtc);
    assert.equal(result.periods[1].lord, "Saturn");
  }
});


test("calculates Pada quarter progress and birth balance across all 108 Nakshatra Padas", () => {
  const padaSpan = nakshatraSpan / 4;
  const yearLengthDays = 365.25;
  const lords = [
    { lord: "Ketu", years: 7 }, { lord: "Venus", years: 20 },
    { lord: "Sun", years: 6 }, { lord: "Moon", years: 10 },
    { lord: "Mars", years: 7 }, { lord: "Rahu", years: 18 },
    { lord: "Jupiter", years: 16 }, { lord: "Saturn", years: 19 },
    { lord: "Mercury", years: 17 },
  ] as const;

  for (let nakshatra = 0; nakshatra < 27; nakshatra++) {
    for (let pada = 0; pada < 4; pada++) {
      const longitude = nakshatra * nakshatraSpan + pada * padaSpan;
      const result = calculateVimshottariMahadashaPreview({
        birthUtc,
        siderealMoonLongitudeDegrees: longitude,
        yearLengthDays,
      });
      const expectedLord = lords[nakshatra % 9];
      const expectedProgress = pada / 4;
      const expectedBalance = expectedLord.years * yearLengthDays * (1 - expectedProgress);

      assert.equal(result.nakshatraIndex, nakshatra + 1);
      assert.equal(result.startingLord, expectedLord.lord);
      assert.ok(Math.abs(result.nakshatraProgress - expectedProgress) < 1e-12);
      assert.ok(Math.abs(result.balanceAtBirthDays - expectedBalance) < 1e-7);
      assert.ok(Math.abs(result.periods[0].durationDays - expectedBalance) < 1e-7);
      assert.equal(result.periods[0].startUtc, birthUtc);
    }
  }
});


test("assigns the correct starting lord at all 27 exact Nakshatra boundaries for every year convention", () => {
  const lords = [
    "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury",
  ] as const;
  const epsilon = 1e-8;
  for (const yearLengthDays of [360, 365.25, 365.2425, 365.25636] as const) {
    for (let boundaryIndex = 0; boundaryIndex < 27; boundaryIndex++) {
      const boundary = boundaryIndex * nakshatraSpan;
      const exact = calculateVimshottariMahadashaPreview({
        birthUtc,
        siderealMoonLongitudeDegrees: boundary,
        yearLengthDays,
      });
      const before = calculateVimshottariMahadashaPreview({
        birthUtc,
        siderealMoonLongitudeDegrees: boundary - epsilon,
        yearLengthDays,
      });
      assert.equal(exact.nakshatraIndex, boundaryIndex + 1);
      assert.equal(exact.startingLord, lords[boundaryIndex % 9]);
      assert.equal(before.nakshatraIndex, boundaryIndex === 0 ? 27 : boundaryIndex);
      assert.equal(before.startingLord, lords[(boundaryIndex + 26) % 9]);
      assert.equal(exact.yearLengthDays, yearLengthDays);
      assert.ok(Number.isFinite(exact.balanceAtBirthDays));
    }
  }
});

test("keeps Pada transition probes on the correct side of each quarter boundary", () => {
  const epsilon = 1e-8;
  for (let nakshatra = 0; nakshatra < 27; nakshatra++) {
    for (let padaBoundary = 1; padaBoundary < 4; padaBoundary++) {
      const boundary = nakshatra * nakshatraSpan + padaBoundary * (nakshatraSpan / 4);
      const before = calculateVimshottariMahadashaPreview({
        birthUtc,
        siderealMoonLongitudeDegrees: boundary - epsilon,
      });
      const exact = calculateVimshottariMahadashaPreview({
        birthUtc,
        siderealMoonLongitudeDegrees: boundary,
      });
      const after = calculateVimshottariMahadashaPreview({
        birthUtc,
        siderealMoonLongitudeDegrees: boundary + epsilon,
      });
      assert.equal(before.nakshatraIndex, nakshatra + 1);
      assert.equal(exact.nakshatraIndex, nakshatra + 1);
      assert.equal(after.nakshatraIndex, nakshatra + 1);
      assert.ok(before.nakshatraProgress < padaBoundary / 4);
      assert.ok(Math.abs(exact.nakshatraProgress - padaBoundary / 4) < 1e-12);
      assert.ok(after.nakshatraProgress > padaBoundary / 4);
      assert.equal(before.startingLord, exact.startingLord);
      assert.equal(after.startingLord, exact.startingLord);
    }
  }
});
