import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariPranaForSookshma, calculateVimshottariPranaPreview } from "./vimshottari-prana";
import { calculateVimshottariBirthPreview } from "./vimshottari-birth-preview";

const input = {
  mahadashaLord: "Ketu" as const,
  antardashaLord: "Venus" as const,
  pratyantardashaLord: "Sun" as const,
  sookshmaLord: "Moon" as const,
  sookshmaStartUtc: "2024-01-01T00:00:00.000Z",
  sookshmaEndUtc: "2024-01-11T00:00:00.000Z",
};

test("splits one complete Sookshma interval into nine ordered Prana periods", () => {
  const result = calculateVimshottariPranaPreview(input);
  assert.equal(result.releaseStatus, "research_only");
  assert.deepEqual(result.periods.map((period) => period.pranaLord), [
    "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury", "Ketu", "Venus", "Sun",
  ]);
  assert.equal(result.periods.length, 9);
  assert.equal(result.periods[0].startUtc, input.sookshmaStartUtc);
  assert.equal(result.periods[8].endUtc, input.sookshmaEndUtc);
  assert.equal(result.periods[0].theoreticalStartUtc, input.sookshmaStartUtc);
  assert.equal(result.periods[8].theoreticalEndUtc, input.sookshmaEndUtc);
  const sum = result.periods.reduce((total, period) => total + period.fullDurationDays, 0);
  assert.ok(Math.abs(sum - 10) < 1e-8);
  for (let index = 1; index < result.periods.length; index++) {
    assert.equal(result.periods[index].startUtc, result.periods[index - 1].endUtc);
  }
});

test("clips visible Prana periods without changing the theoretical sequence", () => {
  const result = calculateVimshottariPranaPreview({
    ...input,
    clipStartUtc: "2024-01-02T00:00:00.000Z",
    clipEndUtc: "2024-01-09T00:00:00.000Z",
  });
  assert.equal(result.periods[0].startUtc, "2024-01-02T00:00:00.000Z");
  assert.equal(result.periods[result.periods.length - 1].endUtc, "2024-01-09T00:00:00.000Z");
  assert.ok(result.periods.every((period) => period.visibleDurationDays > 0));
  assert.ok(result.periods.every((period) =>
    Date.parse(period.startUtc) >= Date.parse(period.theoreticalStartUtc) &&
    Date.parse(period.endUtc) <= Date.parse(period.theoreticalEndUtc)
  ));
  assert.ok(result.periods.every((period) =>
    Date.parse(period.theoreticalEndUtc) > Date.parse(period.theoreticalStartUtc)
  ));
});

test("rejects invalid Sookshma boundaries and lords", () => {
  assert.throws(() => calculateVimshottariPranaPreview({
    ...input,
    sookshmaEndUtc: input.sookshmaStartUtc,
  }));
  assert.throws(() => calculateVimshottariPranaPreview({
    ...input,
    sookshmaLord: "Invalid" as never,
  }));
});

test("adapts a generated Sookshma record without callers remapping its fields", () => {
  const result = calculateVimshottariPranaForSookshma({
    mahadashaLord: "Ketu",
    antardashaLord: "Venus",
    pratyantardashaLord: "Sun",
    sookshmaLord: "Moon",
    startUtc: input.sookshmaStartUtc,
    endUtc: input.sookshmaEndUtc,
    theoreticalStartUtc: input.sookshmaStartUtc,
    theoreticalEndUtc: input.sookshmaEndUtc,
  });
  assert.equal(result.periods.length, 9);
  assert.ok(result.periods.every((period) =>
    period.mahadashaLord === "Ketu" &&
    period.antardashaLord === "Venus" &&
    period.pratyantardashaLord === "Sun" &&
    period.sookshmaLord === "Moon"
  ));
});

test("uses theoretical Sookshma boundaries when the visible interval is birth-clipped", () => {
  const result = calculateVimshottariPranaForSookshma({
    mahadashaLord: "Ketu",
    antardashaLord: "Venus",
    pratyantardashaLord: "Sun",
    sookshmaLord: "Moon",
    startUtc: "2024-01-04T00:00:00.000Z",
    endUtc: input.sookshmaEndUtc,
    theoreticalStartUtc: input.sookshmaStartUtc,
    theoreticalEndUtc: input.sookshmaEndUtc,
  }, {
    clipStartUtc: "2024-01-04T00:00:00.000Z",
  });
  const expected = calculateVimshottariPranaPreview({
    ...input,
    clipStartUtc: "2024-01-04T00:00:00.000Z",
  });
  assert.deepEqual(result.periods, expected.periods);
  assert.equal(result.periods[0].startUtc, "2024-01-04T00:00:00.000Z");
  assert.equal(result.periods[0].theoreticalStartUtc, "2024-01-03T00:00:00.000Z");
  assert.equal(result.periods[0].pranaLord, "Jupiter");
});

test("defaults adapter output to the Sookshma record's visible interval", () => {
  const period = {
    mahadashaLord: "Ketu" as const,
    antardashaLord: "Venus" as const,
    pratyantardashaLord: "Sun" as const,
    sookshmaLord: "Moon" as const,
    startUtc: "2024-01-04T00:00:00.000Z",
    endUtc: "2024-01-06T20:00:00.000Z",
    theoreticalStartUtc: input.sookshmaStartUtc,
    theoreticalEndUtc: input.sookshmaEndUtc,
  };
  const result = calculateVimshottariPranaForSookshma(period);
  const expected = calculateVimshottariPranaPreview({
    ...input,
    clipStartUtc: period.startUtc,
    clipEndUtc: period.endUtc,
  });
  assert.deepEqual(result.periods, expected.periods);
  assert.equal(result.periods[0].startUtc, period.startUtc);
  assert.equal(result.periods[result.periods.length - 1].endUtc, period.endUtc);
});


test("integrates Prana adapter with a birth-clipped Sookshma from the birth preview", () => {
  const birthUtc = "2000-01-01T12:00:00.000Z";
  const birthPreview = calculateVimshottariBirthPreview({
    birthUtc,
    siderealMoonLongitudeDegrees: (360 / 27) / 2,
  });
  const sookshma = birthPreview.sookshmaPeriods[0];
  const result = calculateVimshottariPranaForSookshma(sookshma);

  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.yearLengthDays, birthPreview.yearLengthDays);
  assert.equal(result.periods[0].startUtc, birthUtc);
  assert.equal(result.periods[0].theoreticalStartUtc, sookshma.theoreticalStartUtc);
  assert.equal(result.periods[result.periods.length - 1].endUtc, sookshma.endUtc);
  assert.ok(result.periods.every((period) => period.visibleDurationDays > 0));

  const fullTimeline = calculateVimshottariPranaForSookshma(sookshma, {
    clipStartUtc: sookshma.theoreticalStartUtc,
    clipEndUtc: sookshma.theoreticalEndUtc,
  });
  const theoreticalSookshmaDays = (
    Date.parse(sookshma.theoreticalEndUtc) -
    Date.parse(sookshma.theoreticalStartUtc)
  ) / 86_400_000;
  const fullPranaDays = fullTimeline.periods.reduce(
    (sum, period) => sum + period.fullDurationDays,
    0,
  );
  assert.equal(fullTimeline.periods.length, 9);
  assert.equal(fullTimeline.periods[0].startUtc, sookshma.theoreticalStartUtc);
  assert.equal(fullTimeline.periods[0].theoreticalStartUtc, sookshma.theoreticalStartUtc);
  assert.equal(fullTimeline.periods[fullTimeline.periods.length - 1].endUtc, sookshma.theoreticalEndUtc);
  assert.equal(fullTimeline.periods[fullTimeline.periods.length - 1].theoreticalEndUtc, sookshma.theoreticalEndUtc);
  assert.ok(Math.abs(fullPranaDays - theoreticalSookshmaDays) < 0.00002);

  for (let index = 1; index < fullTimeline.periods.length; index++) {
    assert.equal(fullTimeline.periods[index].startUtc, fullTimeline.periods[index - 1].endUtc);
  }
});
