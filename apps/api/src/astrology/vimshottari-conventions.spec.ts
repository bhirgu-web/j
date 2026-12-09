import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveVimshottariYearLengthDays } from "./vimshottari-conventions";
import { calculateVimshottariMahadashaPreview } from "./vimshottari-dasha";
import { calculateVimshottariAntardashaPreview } from "./vimshottari-antardasha";
import { calculateVimshottariPratyantardashaPreview } from "./vimshottari-pratyantardasha";
import { calculateVimshottariSookshmaPreview } from "./vimshottari-sookshma";
import { calculateVimshottariPranaForSookshma } from "./vimshottari-prana";
import { calculateVimshottariBirthPreview } from "./vimshottari-birth-preview";
import { calculateVimshottariFullTimeline } from "./vimshottari-full-timeline";

const birthUtc = "2000-01-01T12:00:00.000Z";
const start = "2000-01-01T00:00:00.000Z";
const atDays = (days: number) => new Date(Date.parse(start) + days * 86400000).toISOString();
const birthAtDays = (days: number) => new Date(Date.parse(birthUtc) + days * 86400000).toISOString();

test("defaults to 365.25 days and validates explicit year-length options", () => {
  assert.equal(resolveVimshottariYearLengthDays(), 365.25);
  assert.equal(resolveVimshottariYearLengthDays(360), 360);
  assert.equal(resolveVimshottariYearLengthDays(365.25), 365.25);
  assert.throws(() => resolveVimshottariYearLengthDays(0), RangeError);
  assert.throws(() => resolveVimshottariYearLengthDays(Number.NaN), RangeError);
  assert.throws(() => resolveVimshottariYearLengthDays(500), RangeError);
});

test("360-day convention is consistent from Mahadasha through Prana", () => {
  const mdEnd = atDays(7 * 360);
  const md = calculateVimshottariMahadashaPreview({
    birthUtc, siderealMoonLongitudeDegrees: 0, yearLengthDays: 360,
  });
  assert.equal(md.yearLengthDays, 360);
  assert.equal(md.periods[0].theoreticalEndUtc, birthAtDays(7 * 360));

  const interval = {
    mahadashaLord: "Ketu" as const,
    mahadashaStartUtc: start,
    mahadashaEndUtc: mdEnd,
    yearLengthDays: 360,
  };
  const ad = calculateVimshottariAntardashaPreview(interval);
  const pd = calculateVimshottariPratyantardashaPreview(interval);
  const sd = calculateVimshottariSookshmaPreview(interval);
  assert.equal(ad.yearLengthDays, 360);
  assert.ok(ad.periods.every((period) => period.yearLengthDays === 360));
  assert.equal(pd.yearLengthDays, 360);
  assert.ok(pd.periods.every((period) => period.yearLengthDays === 360));
  assert.equal(sd.yearLengthDays, 360);
  assert.equal(sd.periods.length, 729);
  assert.ok(Math.abs(ad.periods.reduce((sum, item) => sum + item.fullDurationDays, 0) - 2520) < 1e-8);
  assert.ok(Math.abs(pd.periods.reduce((sum, item) => sum + item.fullDurationDays, 0) - 2520) < 1e-8);
  assert.ok(Math.abs(sd.periods.reduce((sum, item) => sum + item.fullDurationDays, 0) - 2520) < 1e-8);

  const prana = calculateVimshottariPranaForSookshma(sd.periods[0]);
  assert.equal(prana.yearLengthDays, 360);
  assert.equal(prana.periods[0].yearLengthDays, 360);
});

test("birth preview and complete timeline preserve the selected convention", () => {
  const birth = calculateVimshottariBirthPreview({
    birthUtc, siderealMoonLongitudeDegrees: 0, yearLengthDays: 360,
  });
  assert.equal(birth.yearLengthDays, 360);
  assert.equal(birth.startingMahadasha.theoreticalEndUtc, birthAtDays(7 * 360));
  assert.ok(birth.sookshmaPeriods.every((period) => period.yearLengthDays === 360));

  const full = calculateVimshottariFullTimeline({
    birthUtc, siderealMoonLongitudeDegrees: 0, yearLengthDays: 360,
  });
  assert.equal(full.yearLengthDays, 360);
  assert.equal(full.periods[0].mahadasha.theoreticalEndUtc, birthAtDays(7 * 360));
  assert.ok(full.periods.every((period) =>
    period.sookshmaPeriods.every((sookshma) => sookshma.yearLengthDays === 360)
  ));
});

test("legacy default keeps existing 365.25-day behavior", () => {
  const result = calculateVimshottariMahadashaPreview({
    birthUtc, siderealMoonLongitudeDegrees: 0,
  });
  assert.equal(result.yearLengthDays, 365.25);
  assert.equal(result.periods[0].theoreticalEndUtc, birthAtDays(7 * 365.25));
});
