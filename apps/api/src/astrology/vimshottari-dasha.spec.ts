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
  assert.equal(result.periods[0].durationDays, result.balanceAtBirthDays);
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
