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
  // A child interval must remain inside its complete theoretical parent;
  // it need not begin at the parent's start if earlier sub-periods elapsed.
  const firstAd = result.antardashaPeriods[0];
  const firstPd = result.pratyantardashaPeriods[0];
  const firstSd = result.sookshmaPeriods[0];
  assert.ok(
    new Date(firstPd.theoreticalStartUtc) >= new Date(firstAd.theoreticalStartUtc) &&
    new Date(firstPd.theoreticalEndUtc) <= new Date(firstAd.theoreticalEndUtc),
  );
  assert.ok(
    new Date(firstSd.theoreticalStartUtc) >= new Date(firstPd.theoreticalStartUtc) &&
    new Date(firstSd.theoreticalEndUtc) <= new Date(firstPd.theoreticalEndUtc),
  );
  assert.ok(
    new Date(result.antardashaPeriods[0].theoreticalStartUtc) < new Date(birthUtc),
  );

  const fullEnd = result.startingMahadasha.theoreticalEndUtc;
  for (const periods of [
    result.antardashaPeriods,
    result.pratyantardashaPeriods,
    result.sookshmaPeriods,
  ]) {
    assert.ok(new Date(periods[0].theoreticalStartUtc) <= new Date(birthUtc));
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



test("keeps birth-clipped nested periods aligned across Nakshatra progress and year conventions", () => {
  const nakshatraSpan = 360 / 27;
  for (const yearLengthDays of [360, 365.25, 365.2425, 365.25636] as const) {
    for (const progress of [0, 0.01, 0.1, 0.25, 0.5, 0.9]) {
      const result = calculateVimshottariBirthPreview({
        birthUtc,
        siderealMoonLongitudeDegrees: nakshatraSpan * progress,
        yearLengthDays,
      });
      assert.equal(result.yearLengthDays, yearLengthDays);
    assert.equal(result.startingMahadasha.startUtc, birthUtc);
    assert.equal(result.antardashaPeriods[0].startUtc, birthUtc);
    assert.equal(result.pratyantardashaPeriods[0].startUtc, birthUtc);
    assert.equal(result.sookshmaPeriods[0].startUtc, birthUtc);

    for (const periods of [
      result.antardashaPeriods,
      result.pratyantardashaPeriods,
      result.sookshmaPeriods,
    ]) {
      for (let index = 1; index < periods.length; index++) {
        assert.equal(periods[index].startUtc, periods[index - 1].endUtc);
        assert.equal(
          periods[index].theoreticalStartUtc,
          periods[index - 1].theoreticalEndUtc,
        );
      }
      assert.ok(periods.every((period) =>
        Date.parse(period.startUtc) >= Date.parse(birthUtc) &&
        Date.parse(period.endUtc) > Date.parse(period.startUtc)
      ));
    }

    for (const pd of result.pratyantardashaPeriods) {
      const parent = result.antardashaPeriods.find((ad) =>
        ad.antardashaLord === pd.antardashaLord &&
        ad.theoreticalStartUtc <= pd.theoreticalStartUtc &&
        ad.theoreticalEndUtc >= pd.theoreticalEndUtc
      );
      assert.ok(parent, "each Pratyantardasha must remain within its Antardasha");
    }
    for (const sd of result.sookshmaPeriods) {
      const parent = result.pratyantardashaPeriods.find((pd) =>
        pd.antardashaLord === sd.antardashaLord &&
        pd.pratyantardashaLord === sd.pratyantardashaLord &&
        pd.theoreticalStartUtc <= sd.theoreticalStartUtc &&
        pd.theoreticalEndUtc >= sd.theoreticalEndUtc
      );
      assert.ok(parent, "each Sookshma period must remain within its Pratyantardasha");
      }
    }
  }
});


test("propagates every supported year-length convention through all birth-preview levels", () => {
  for (const yearLengthDays of [360, 365.25, 365.2425, 365.25636] as const) {
    const result = calculateVimshottariBirthPreview({
      birthUtc,
      siderealMoonLongitudeDegrees: (360 / 27) / 3,
      yearLengthDays,
    });
    assert.equal(result.yearLengthDays, yearLengthDays);
    assert.ok(result.antardashaPeriods.every((period) => period.yearLengthDays === yearLengthDays));
    assert.ok(result.pratyantardashaPeriods.every((period) => period.yearLengthDays === yearLengthDays));
    assert.ok(result.sookshmaPeriods.every((period) => period.yearLengthDays === yearLengthDays));

    const theoreticalMahadashaDays = (
      Date.parse(result.startingMahadasha.theoreticalEndUtc) -
      Date.parse(result.startingMahadasha.theoreticalStartUtc)
    ) / 86_400_000;

    for (const periods of [
      result.antardashaPeriods,
      result.pratyantardashaPeriods,
      result.sookshmaPeriods,
    ]) {
      assert.equal(periods[0].startUtc, birthUtc);
      assert.equal(periods.at(-1)?.endUtc, result.startingMahadasha.theoreticalEndUtc);
      assert.equal(
        periods[0].theoreticalStartUtc,
        result.startingMahadasha.theoreticalStartUtc,
      );
      assert.equal(
        periods.at(-1)?.theoreticalEndUtc,
        result.startingMahadasha.theoreticalEndUtc,
      );
      const fullNestedDays = periods.reduce(
        (sum, period) =>
          sum + (Date.parse(period.theoreticalEndUtc) - Date.parse(period.theoreticalStartUtc)) / 86_400_000,
        0,
      );
      assert.ok(
        Math.abs(fullNestedDays - theoreticalMahadashaDays) < 1e-10,
        "theoretical child boundaries must partition the complete Mahadasha",
      );
      for (const period of periods) {
        const boundaryDurationDays = (
          Date.parse(period.theoreticalEndUtc) - Date.parse(period.theoreticalStartUtc)
        ) / 86_400_000;
        assert.ok(
          Math.abs(boundaryDurationDays - period.fullDurationDays) <= 0.00002,
          "reported full duration must match its UTC theoretical boundaries",
        );
      }
      for (let index = 1; index < periods.length; index++) {
        assert.equal(periods[index].startUtc, periods[index - 1].endUtc);
      }
    }
  }
});
