import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariAntardashaPreview } from "./vimshottari-antardasha";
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


test("all Jupiter Antardashas partition into nine continuous Pratyantardashas under both year conventions", () => {
  for (const yearLengthDays of [360, 365.25]) {
    const mahadashaEnd = days(16 * yearLengthDays);
    const antardashas = calculateVimshottariAntardashaPreview({
      mahadashaLord: "Jupiter",
      mahadashaStartUtc: start,
      mahadashaEndUtc: mahadashaEnd,
      yearLengthDays,
    });

    assert.equal(antardashas.periods.length, 9);
    const allPratyantardashas = antardashas.periods.flatMap((antardasha) => {
      const nested = calculateVimshottariPratyantardashaPreview({
        mahadashaLord: "Jupiter",
        mahadashaStartUtc: antardasha.theoreticalStartUtc,
        mahadashaEndUtc: antardasha.theoreticalEndUtc,
        yearLengthDays,
      });
      assert.equal(nested.periods.length, 9);
      assert.ok(nested.periods.every((period) =>
        period.antardashaLord === antardasha.antardashaLord &&
        period.yearLengthDays === yearLengthDays &&
        Date.parse(period.theoreticalStartUtc) >= Date.parse(antardasha.theoreticalStartUtc) &&
        Date.parse(period.theoreticalEndUtc) <= Date.parse(antardasha.theoreticalEndUtc)
      ));
      assert.equal(nested.periods[0].theoreticalStartUtc, antardasha.theoreticalStartUtc);
      assert.equal(nested.periods.at(-1)?.theoreticalEndUtc, antardasha.theoreticalEndUtc);
      for (let index = 1; index < nested.periods.length; index++) {
        assert.equal(nested.periods[index].theoreticalStartUtc, nested.periods[index - 1].theoreticalEndUtc);
      }
      const nestedDays = nested.periods.reduce((sum, period) => sum + period.fullDurationDays, 0);
      assert.ok(Math.abs(nestedDays - antardasha.fullDurationDays) < 1e-7);
      return nested.periods;
    });

    assert.equal(allPratyantardashas.length, 81);
    const totalDays = allPratyantardashas.reduce((sum, period) => sum + period.fullDurationDays, 0);
    assert.ok(Math.abs(totalDays - 16 * yearLengthDays) < 1e-6);
    assert.equal(allPratyantardashas[0].theoreticalStartUtc, start);
    assert.equal(allPratyantardashas.at(-1)?.theoreticalEndUtc, mahadashaEnd);
  }
});
