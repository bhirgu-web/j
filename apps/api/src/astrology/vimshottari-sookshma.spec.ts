import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariSookshmaPreview } from "./vimshottari-sookshma";
import { calculateVimshottariPranaForSookshma, calculateVimshottariPranaPreview } from "./vimshottari-prana";

const start = "2000-01-01T00:00:00.000Z";
const days = (value: number) => new Date(Date.parse(start) + value * 86400000).toISOString();

test("Ketu Mahadasha expands into 729 nested Sookshma periods", () => {
  const result = calculateVimshottariSookshmaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
  });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.periods.length, 729);
  assert.deepEqual(
    result.periods.slice(0, 9).map((period) => period.sookshmaLord),
    ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"],
  );
  assert.ok(result.periods.every((period) => period.mahadashaLord === "Ketu"));
  assert.ok(result.periods.slice(0, 9).every((period) =>
    period.antardashaLord === "Ketu" && period.pratyantardashaLord === "Ketu"
  ));
  assert.equal(result.periods[9].pratyantardashaLord, "Venus");
  assert.equal(result.periods[9].sookshmaLord, "Venus");
});

test("four-level periods are contiguous and partition the full Mahadasha", () => {
  const result = calculateVimshottariSookshmaPreview({
    mahadashaLord: "Venus",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(20 * 365.25),
  });
  assert.equal(result.periods.length, 729);
  assert.equal(result.periods[0].antardashaLord, "Venus");
  assert.equal(result.periods[0].pratyantardashaLord, "Venus");
  assert.equal(result.periods[0].sookshmaLord, "Venus");
  for (let index = 1; index < result.periods.length; index++) {
    assert.equal(result.periods[index].startUtc, result.periods[index - 1].endUtc);
  }
  assert.equal(result.periods[0].startUtc, start);
  assert.equal(result.periods.at(-1)?.endUtc, days(20 * 365.25));
  const total = result.periods.reduce((sum, period) => sum + period.visibleDurationDays, 0);
  assert.ok(Math.abs(total - 20 * 365.25) < 1e-5);
});

test("clips four-level timeline at requested window", () => {
  const clipStart = days(100);
  const clipEnd = days(500);
  const result = calculateVimshottariSookshmaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
    clipStartUtc: clipStart,
    clipEndUtc: clipEnd,
  });
  assert.equal(result.periods[0].startUtc, clipStart);
  assert.equal(result.periods.at(-1)?.endUtc, clipEnd);
  assert.ok(result.periods.every((period) =>
    Date.parse(period.startUtc) >= Date.parse(clipStart) &&
    Date.parse(period.endUtc) <= Date.parse(clipEnd)
  ));
  const total = result.periods.reduce((sum, period) => sum + period.visibleDurationDays, 0);
  assert.ok(Math.abs(total - 400) < 1e-8);
});

test("rejects invalid Mahadasha and clipping timestamps", () => {
  assert.throws(() => calculateVimshottariSookshmaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: "bad",
    mahadashaEndUtc: days(7 * 365.25),
  }), /ISO-8601/);
  assert.throws(() => calculateVimshottariSookshmaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
    clipStartUtc: days(5),
    clipEndUtc: days(5),
  }), /Clip end/);
});

test("birth-clipped Sookshma retains its full parent span for Prana subdivision", () => {
  const clipStart = days(100);
  const clipEnd = days(500);
  const result = calculateVimshottariSookshmaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
    clipStartUtc: clipStart,
    clipEndUtc: clipEnd,
  });
  const visible = result.periods[0];
  assert.equal(visible.startUtc, clipStart);
  assert.ok(Date.parse(visible.theoreticalStartUtc) < Date.parse(visible.startUtc));
  const viaAdapter = calculateVimshottariPranaForSookshma(visible, {
    clipStartUtc: visible.startUtc,
    clipEndUtc: visible.endUtc,
  });
  const direct = calculateVimshottariPranaPreview({
    mahadashaLord: visible.mahadashaLord,
    antardashaLord: visible.antardashaLord,
    pratyantardashaLord: visible.pratyantardashaLord,
    sookshmaLord: visible.sookshmaLord,
    sookshmaStartUtc: visible.theoreticalStartUtc,
    sookshmaEndUtc: visible.theoreticalEndUtc,
    clipStartUtc: visible.startUtc,
    clipEndUtc: visible.endUtc,
  });
  assert.deepEqual(viaAdapter.periods, direct.periods);
});
