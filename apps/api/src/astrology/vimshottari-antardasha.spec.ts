import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariAntardashaPreview } from "./vimshottari-antardasha";

const start = "2000-01-01T00:00:00.000Z";
const days = (value: number) => new Date(Date.parse(start) + value * 86400000).toISOString();

test("Ketu Mahadasha Antardashas follow the nine-lord sequence", () => {
  const result = calculateVimshottariAntardashaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
  });
  assert.equal(result.releaseStatus, "research_only");
  assert.deepEqual(
    result.periods.map((period) => period.antardashaLord),
    ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"],
  );
  assert.equal(result.periods.length, 9);
});

test("Antardasha durations use the proportional Vimshottari 120-year fraction", () => {
  const result = calculateVimshottariAntardashaPreview({
    mahadashaLord: "Venus",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(20 * 365.25),
  });
  const first = result.periods[0];
  assert.equal(first.antardashaLord, "Venus");
  assert.ok(Math.abs(first.fullDurationDays - (20 * 20 / 120 * 365.25)) < 1e-9);
  const total = result.periods.reduce((sum, period) => sum + period.fullDurationDays, 0);
  assert.ok(Math.abs(total - 20 * 365.25) < 1e-8);
  for (let index = 1; index < result.periods.length; index++) {
    assert.equal(result.periods[index].startUtc, result.periods[index - 1].endUtc);
  }
  assert.equal(result.periods.at(-1)?.endUtc, days(20 * 365.25));
});

test("clips Antardashas to a birth window without changing their theoretical order", () => {
  const mdEnd = days(7 * 365.25);
  const clipStart = days(100);
  const clipEnd = days(500);
  const result = calculateVimshottariAntardashaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: mdEnd,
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

test("rejects invalid Mahadasha duration, dates and lords", () => {
  assert.throws(() => calculateVimshottariAntardashaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(100),
  }), /selected yearLengthDays convention/);
  assert.throws(() => calculateVimshottariAntardashaPreview({
    mahadashaLord: "Ketu",
    mahadashaStartUtc: "invalid",
    mahadashaEndUtc: days(7 * 365.25),
  }), /ISO-8601/);
  assert.throws(() => calculateVimshottariAntardashaPreview({
    mahadashaLord: "unknown" as "Ketu",
    mahadashaStartUtc: start,
    mahadashaEndUtc: days(7 * 365.25),
  }), /Unknown/);
});

test("matches the published Jupiter Mahadasha Jupiter and Saturn Antardasha arithmetic", () => {
  // Published worked formula: (16 × sub-lord years) / 120.
  // Use the article's 360-day arithmetic convention for the test fixture.
  const yearLengthDays = 360;
  const mdDays = 16 * yearLengthDays;
  const mdEnd = new Date(Date.parse(start) + mdDays * 86400000).toISOString();
  const result = calculateVimshottariAntardashaPreview({
    mahadashaLord: "Jupiter",
    mahadashaStartUtc: start,
    mahadashaEndUtc: mdEnd,
    yearLengthDays,
  });

  assert.deepEqual(
    result.periods.slice(0, 3).map((period) => period.antardashaLord),
    ["Jupiter", "Saturn", "Mercury"],
  );
  assert.equal(result.yearLengthDays, yearLengthDays);
  assert.ok(Math.abs(result.periods[0].fullDurationDays - (16 * 16 / 120 * 360)) < 1e-8);
  assert.ok(Math.abs(result.periods[1].fullDurationDays - (16 * 19 / 120 * 360)) < 1e-8);
  assert.ok(Math.abs(result.periods[2].fullDurationDays - (16 * 17 / 120 * 360)) < 1e-8);
  const total = result.periods.reduce((sum, period) => sum + period.fullDurationDays, 0);
  assert.ok(Math.abs(total - mdDays) < 1e-7);
  assert.equal(result.periods.at(-1)?.theoreticalEndUtc, mdEnd);
});

test("all nine Jupiter Mahadasha Antardashas partition both supported year conventions", () => {
  for (const yearLengthDays of [360, 365.25]) {
    const mdDays = 16 * yearLengthDays;
    const mdEnd = new Date(Date.parse(start) + mdDays * 86400000).toISOString();
    const result = calculateVimshottariAntardashaPreview({
      mahadashaLord: "Jupiter",
      mahadashaStartUtc: start,
      mahadashaEndUtc: mdEnd,
      yearLengthDays,
    });
    const expectedLords = ["Jupiter", "Saturn", "Mercury", "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu"];
    assert.equal(result.periods.length, 9);
    assert.deepEqual(result.periods.map((period) => period.antardashaLord), expectedLords);
    assert.ok(result.periods.every((period) => period.yearLengthDays === yearLengthDays));

    for (let index = 0; index < result.periods.length; index++) {
      const period = result.periods[index];
      const subLordYears = [16, 19, 17, 7, 20, 6, 10, 7, 18][index];
      const expectedDays = 16 * subLordYears / 120 * yearLengthDays;
      assert.ok(Math.abs(period.fullDurationDays - expectedDays) < 1e-8);
      assert.ok(Math.abs(
        (Date.parse(period.theoreticalEndUtc) - Date.parse(period.theoreticalStartUtc)) / 86400000 - expectedDays
      ) < 0.00002);
      if (index > 0) {
        assert.equal(period.theoreticalStartUtc, result.periods[index - 1].theoreticalEndUtc);
      }
    }

    const totalDays = result.periods.reduce((sum, period) => sum + period.fullDurationDays, 0);
    assert.ok(Math.abs(totalDays - mdDays) < 1e-7);
    assert.equal(result.periods[0].theoreticalStartUtc, start);
    assert.equal(result.periods.at(-1)?.theoreticalEndUtc, mdEnd);
  }
});
