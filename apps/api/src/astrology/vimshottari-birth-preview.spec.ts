import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariBirthPreview } from "./vimshottari-birth-preview";

const birthUtc = "2000-01-01T12:00:00.000Z";

test("integrates all nested Dasha levels from an exact Nakshatra start", () => {
  const result = calculateVimshottariBirthPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: 0,
  });

  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.startingMahadasha.lord, "Ketu");
  assert.equal(result.startingMahadasha.startUtc, birthUtc);
  assert.equal(result.startingMahadasha.theoreticalStartUtc, birthUtc);
  assert.equal(result.antardashaPeriods.length, 9);
  assert.equal(result.pratyantardashaPeriods.length, 81);
  assert.equal(result.sookshmaPeriods.length, 729);

  for (const periods of [
    result.antardashaPeriods,
    result.pratyantardashaPeriods,
    result.sookshmaPeriods,
  ]) {
    assert.equal(periods[0].startUtc, birthUtc);
    assert.equal(
      periods[periods.length - 1].endUtc,
      result.startingMahadasha.theoreticalEndUtc,
    );
    for (let index = 0; index < periods.length; index++) {
      assert.ok(new Date(periods[index].startUtc) >= new Date(birthUtc));
      assert.ok(new Date(periods[index].endUtc) > new Date(periods[index].startUtc));
      if (index > 0) assert.equal(periods[index].startUtc, periods[index - 1].endUtc);
    }
  }
});

test("clips nested Dasha periods to birth when the starting Mahadasha is already underway", () => {
  const result = calculateVimshottariBirthPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: (360 / 27) / 2,
  });

  assert.ok(new Date(result.startingMahadasha.theoreticalStartUtc) < new Date(birthUtc));
  assert.equal(result.startingMahadasha.startUtc, birthUtc);
  assert.equal(result.antardashaPeriods[0].startUtc, birthUtc);
  assert.equal(result.pratyantardashaPeriods[0].startUtc, birthUtc);
  assert.equal(result.sookshmaPeriods[0].startUtc, birthUtc);
  // Nested theoretical boundaries must remain anchored to the full parent
  // intervals even when their visible portions begin at the birth instant.
  assert.equal(
    result.pratyantardashaPeriods[0].theoreticalStartUtc,
    result.antardashaPeriods[0].theoreticalStartUtc,
  );
  assert.equal(
    result.sookshmaPeriods[0].theoreticalStartUtc,
    result.pratyantardashaPeriods[0].theoreticalStartUtc,
  );
  assert.ok(
    new Date(result.antardashaPeriods[0].theoreticalStartUtc) < new Date(birthUtc),
  );

  const fullStart = result.startingMahadasha.theoreticalStartUtc;
  const fullEnd = result.startingMahadasha.theoreticalEndUtc;
  for (const periods of [
    result.antardashaPeriods,
    result.pratyantardashaPeriods,
    result.sookshmaPeriods,
  ]) {
    assert.equal(periods[0].theoreticalStartUtc, fullStart);
    assert.equal(periods.at(-1)?.theoreticalEndUtc, fullEnd);
    for (let index = 1; index < periods.length; index++) {
      assert.equal(
        periods[index].theoreticalStartUtc,
        periods[index - 1].theoreticalEndUtc,
      );
    }
  }
  for (const periods of [
    result.antardashaPeriods,
    result.pratyantardashaPeriods,
    result.sookshmaPeriods,
  ]) {
    assert.ok(periods.every((period) => new Date(period.startUtc) >= new Date(birthUtc)));
    assert.equal(
      periods[periods.length - 1].endUtc,
      result.startingMahadasha.theoreticalEndUtc,
    );
  }
});
