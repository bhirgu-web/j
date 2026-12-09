import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariPratyantardashaPreview } from "./vimshottari-pratyantardasha";

const start = "2000-01-01T00:00:00.000Z";
const days = (value: number) => new Date(Date.parse(start) + value * 86400000).toISOString();

test("Ketu Mahadasha expands to 81 nested Pratyantardashas in lord order", () => {
  const result = calculateVimshottariPratyantardashaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
  });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.periods.length, 81);
  assert.deepEqual(
    result.periods.slice(0, 9).map((period) => period.pratyantardashaLord),
    ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"],
  );
  assert.ok(result.periods.every((period) => period.mahadashaLord === "Ketu"));
  assert.ok(result.periods.slice(0, 9).every((period) => period.antardashaLord === "Ketu"));
  assert.equal(result.periods[9].antardashaLord, "Venus");
  assert.equal(result.periods[9].pratyantardashaLord, "Venus");
});

test("nested durations partition the Mahadasha and each Antardasha", () => {
  const result = calculateVimshottariPratyantardashaPreview({
    mahadashaLord: "Venus",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(20 * 365.25),
  });
  assert.equal(result.periods.length, 81);
  assert.equal(result.periods[0].antardashaLord, "Venus");
  assert.equal(result.periods[0].pratyantardashaLord, "Venus");
  for (let index = 1; index < result.periods.length; index++) {
    assert.equal(result.periods[index].startUtc, result.periods[index - 1].endUtc);
  }
  assert.equal(result.periods[0].startUtc, start);
  assert.equal(result.periods.at(-1)?.endUtc, days(20 * 365.25));
  const visibleDays = result.periods.reduce((sum, period) => sum + period.visibleDurationDays, 0);
  assert.ok(Math.abs(visibleDays - 20 * 365.25) < 1e-5);
});

test("clips nested periods to a requested date window", () => {
  const clipStart = days(100);
  const clipEnd = days(500);
  const result = calculateVimshottariPratyantardashaPreview({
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
  const visibleDays = result.periods.reduce((sum, period) => sum + period.visibleDurationDays, 0);
  assert.ok(Math.abs(visibleDays - 400) < 1e-8);
});

test("rejects invalid Mahadasha dates and empty clipping windows", () => {
  assert.throws(() => calculateVimshottariPratyantardashaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: "invalid",
    mahadashaEndUtc: days(7 * 365.25),
  }), /ISO-8601/);
  assert.throws(() => calculateVimshottariPratyantardashaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
    clipStartUtc: days(100),
    clipEndUtc: days(100),
  }), /Clip end/);
});
