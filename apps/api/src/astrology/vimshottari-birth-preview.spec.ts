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


test("clips at an Antardasha transition without shifting the theoretical boundary", () => {
  const nakshatraSpan = 360 / 27;
  const firstAntardashaFraction = 7 / 120;
  const epsilon = 1e-7;
  const makePreview = (progress: number) =>
    calculateVimshottariBirthPreview({
      birthUtc,
      siderealMoonLongitudeDegrees: nakshatraSpan * progress,
    });

  const before = makePreview(firstAntardashaFraction - epsilon);
  const exact = makePreview(firstAntardashaFraction);
  const after = makePreview(firstAntardashaFraction + epsilon);

  assert.equal(before.antardashaPeriods[0].antardashaLord, "Ketu");
  assert.equal(after.antardashaPeriods[0].antardashaLord, "Venus");
  assert.equal(before.antardashaPeriods[0].startUtc, birthUtc);
  assert.equal(after.antardashaPeriods[0].startUtc, birthUtc);

  const boundary = exact.antardashaPeriods.find(
    (period) => period.antardashaLord === "Venus",
  );
  assert.ok(boundary);
  assert.ok(
    Math.abs(new Date(boundary.theoreticalStartUtc).getTime() - new Date(birthUtc).getTime()) <= 2,
  );
  assert.equal(boundary.startUtc, birthUtc);
  assert.equal(
    exact.antardashaPeriods[0].theoreticalEndUtc,
    boundary.theoreticalStartUtc,
  );
});

test("clips at a Pratyantardasha transition while preserving its Antardasha parent", () => {
  const nakshatraSpan = 360 / 27;
  const firstAntardashaFraction = 7 / 120;
  const firstPratyantardashaFraction = 7 / 120;
  const transitionProgress =
    firstAntardashaFraction +
    firstAntardashaFraction * firstPratyantardashaFraction;
  const epsilon = 1e-7;
  const makePreview = (progress: number) =>
    calculateVimshottariBirthPreview({
      birthUtc,
      siderealMoonLongitudeDegrees: nakshatraSpan * progress,
    });

  const before = makePreview(transitionProgress - epsilon);
  const exact = makePreview(transitionProgress);
  const after = makePreview(transitionProgress + epsilon);

  assert.equal(before.antardashaPeriods[0].antardashaLord, "Ketu");
  assert.equal(after.antardashaPeriods[0].antardashaLord, "Ketu");
  assert.equal(before.pratyantardashaPeriods[0].pratyantardashaLord, "Ketu");
  assert.equal(after.pratyantardashaPeriods[0].pratyantardashaLord, "Venus");
  assert.equal(before.pratyantardashaPeriods[0].startUtc, birthUtc);
  assert.equal(after.pratyantardashaPeriods[0].startUtc, birthUtc);

  const boundary = exact.pratyantardashaPeriods.find(
    (period) => period.pratyantardashaLord === "Venus",
  );
  assert.ok(boundary);
  assert.ok(
    Math.abs(new Date(boundary.theoreticalStartUtc).getTime() - new Date(birthUtc).getTime()) <= 2,
  );
  assert.equal(boundary.startUtc, birthUtc);
  assert.equal(boundary.antardashaLord, "Ketu");
  assert.equal(
    exact.pratyantardashaPeriods[0].theoreticalEndUtc,
    boundary.theoreticalStartUtc,
  );
  assert.ok(
    new Date(boundary.theoreticalStartUtc) >=
      new Date(exact.antardashaPeriods[0].theoreticalStartUtc),
  );
  assert.ok(
    new Date(boundary.theoreticalEndUtc) <=
      new Date(exact.antardashaPeriods[0].theoreticalEndUtc),
  );
});
