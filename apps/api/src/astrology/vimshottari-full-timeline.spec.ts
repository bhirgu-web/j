import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariFullTimeline } from "./vimshottari-full-timeline";

const birthUtc = "2000-01-01T12:00:00.000Z";
const DAY_MS = 86_400_000;
const TIMESTAMP_TOLERANCE_DAYS = 0.00000002;

function assertTimestampDurationMatches(period: {
  theoreticalStartUtc: string;
  theoreticalEndUtc: string;
  fullDurationDays: number;
}) {
  const timestampDays = (Date.parse(period.theoreticalEndUtc) -
    Date.parse(period.theoreticalStartUtc)) / DAY_MS;
  // ISO timestamps are stored at millisecond precision.
  assert.ok(Math.abs(timestampDays - period.fullDurationDays) <= TIMESTAMP_TOLERANCE_DAYS);
}

test("builds all nine complete Mahadashas and every nested Vimshottari level", () => {
  const result = calculateVimshottariFullTimeline({
    birthUtc,
    siderealMoonLongitudeDegrees: 0,
  });

  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.periods.length, 9);
  assert.deepEqual(result.totals, {
    mahadasha: 9,
    antardasha: 81,
    pratyantardasha: 729,
    sookshma: 6561,
    prana: 59049,
  });

  for (const item of result.periods) {
    const mdStart = item.mahadasha.theoreticalStartUtc;
    const mdEnd = item.mahadasha.theoreticalEndUtc;
    assert.equal(item.mahadasha.startUtc, mdStart);
    assert.equal(item.antardashaPeriods.length, 9);
    assert.equal(item.pratyantardashaPeriods.length, 81);
    assert.equal(item.sookshmaPeriods.length, 729);
    assert.equal(item.pranaPeriods.length, 6561);

    for (const nested of [
      item.antardashaPeriods,
      item.pratyantardashaPeriods,
      item.sookshmaPeriods,
    ]) {
      assert.equal(nested[0].startUtc, mdStart);
      assert.equal(nested[nested.length - 1].endUtc, mdEnd);
      for (let index = 0; index < nested.length; index++) {
        assert.ok(new Date(nested[index].endUtc) > new Date(nested[index].startUtc));
        assertTimestampDurationMatches(nested[index]);
        if (index > 0) {
          assert.equal(nested[index].startUtc, nested[index - 1].endUtc);
        }
      }
    }

    for (const child of item.pratyantardashaPeriods) {
      const parent = item.antardashaPeriods.find(
        (period) => period.antardashaLord === child.antardashaLord,
      );
      assert.ok(parent, "Every Pratyantardasha must map to an Antardasha.");
      assert.ok(Date.parse(child.theoreticalStartUtc) >= Date.parse(parent.theoreticalStartUtc));
      assert.ok(Date.parse(child.theoreticalEndUtc) <= Date.parse(parent.theoreticalEndUtc));
    }

    for (const child of item.pranaPeriods) {
      const parent = item.sookshmaPeriods.find((period) =>
        period.antardashaLord === child.antardashaLord &&
        period.pratyantardashaLord === child.pratyantardashaLord &&
        period.sookshmaLord === child.sookshmaLord,
      );
      assert.ok(parent, "Every Prana period must map to a Sookshma period.");
      assert.ok(Date.parse(child.theoreticalStartUtc) >= Date.parse(parent.theoreticalStartUtc));
      assert.ok(Date.parse(child.theoreticalEndUtc) <= Date.parse(parent.theoreticalEndUtc));
    }

    for (const child of item.sookshmaPeriods) {
      const parent = item.pratyantardashaPeriods.find(
        (period) =>
          period.antardashaLord === child.antardashaLord &&
          period.pratyantardashaLord === child.pratyantardashaLord,
      );
      assert.ok(parent, "Every Sookshma period must map to a Pratyantardasha.");
      assert.ok(Date.parse(child.theoreticalStartUtc) >= Date.parse(parent.theoreticalStartUtc));
      assert.ok(Date.parse(child.theoreticalEndUtc) <= Date.parse(parent.theoreticalEndUtc));
    }
  }

  for (let index = 1; index < result.periods.length; index++) {
    assert.equal(
      result.periods[index].mahadasha.theoreticalStartUtc,
      result.periods[index - 1].mahadasha.theoreticalEndUtc,
    );
  }
});

test("retains the full pre-birth interval of the starting Mahadasha", () => {
  const result = calculateVimshottariFullTimeline({
    birthUtc,
    siderealMoonLongitudeDegrees: (360 / 27) / 2,
  });
  const first = result.periods[0].mahadasha;

  assert.ok(new Date(first.theoreticalStartUtc) < new Date(birthUtc));
  assert.equal(first.startUtc, birthUtc);
  assert.equal(first.endUtc, first.theoreticalEndUtc);
  assert.ok(first.durationDays > 0);
  const theoreticalMahadashaDays = (Date.parse(first.theoreticalEndUtc) -
    Date.parse(first.theoreticalStartUtc)) / 86_400_000;

  const nestedLevels = [
    result.periods[0].antardashaPeriods,
    result.periods[0].pratyantardashaPeriods,
    result.periods[0].sookshmaPeriods,
  ];
  for (const nested of nestedLevels) {
    assert.equal(nested[0].startUtc, first.theoreticalStartUtc);
    assert.equal(nested[nested.length - 1].endUtc, first.theoreticalEndUtc);
    const fullDays = nested.reduce((sum, period) => sum + period.fullDurationDays, 0);
    assert.ok(Math.abs(fullDays - theoreticalMahadashaDays) < TIMESTAMP_TOLERANCE_DAYS);
    for (let index = 1; index < nested.length; index++) {
      assert.equal(nested[index].startUtc, nested[index - 1].endUtc);
    }
  }
});

test("keeps every full nested period consistent under the 360-day year convention", () => {
  const result = calculateVimshottariFullTimeline({
    birthUtc,
    siderealMoonLongitudeDegrees: 0,
    yearLengthDays: 360,
  });

  assert.equal(result.yearLengthDays, 360);
  assert.deepEqual(result.totals, {
    mahadasha: 9,
    antardasha: 81,
    pratyantardasha: 729,
    sookshma: 6561,
    prana: 59049,
  });

  for (const item of result.periods) {
    const mdDays = (Date.parse(item.mahadasha.theoreticalEndUtc) -
      Date.parse(item.mahadasha.theoreticalStartUtc)) / 86_400_000;
    assert.ok(Math.abs(mdDays - item.mahadasha.durationDays) < 0.00002);
    for (const nested of [
      item.antardashaPeriods,
      item.pratyantardashaPeriods,
      item.sookshmaPeriods,
    ]) {
      assert.ok(nested.every((period) => period.yearLengthDays === 360));
      nested.forEach(assertTimestampDurationMatches);
      const totalDays = nested.reduce((sum, period) => sum + period.fullDurationDays, 0);
      assert.ok(Math.abs(totalDays - mdDays) < 0.00002);
      assert.equal(nested[0].startUtc, item.mahadasha.theoreticalStartUtc);
      assert.equal(nested[nested.length - 1].endUtc, item.mahadasha.theoreticalEndUtc);
    }
  }
});


test("preserves complete nested duration partitions for every supported year convention", () => {
  for (const yearLengthDays of [360, 365.25, 365.2425, 365.25636] as const) {
    const result = calculateVimshottariFullTimeline({
      birthUtc,
      siderealMoonLongitudeDegrees: 0,
      yearLengthDays,
    });
    assert.equal(result.yearLengthDays, yearLengthDays);
    assert.equal(
      result.periods.reduce((sum, item) => sum + item.mahadasha.fullYears, 0),
      120,
      "the nine Mahadashas must total the canonical 120-year sequence",
    );
    const totalMahadashaDays = result.periods.reduce(
      (sum, item) => sum + (
        Date.parse(item.mahadasha.theoreticalEndUtc) -
        Date.parse(item.mahadasha.theoreticalStartUtc)
      ) / DAY_MS,
      0,
    );
    assert.ok(
      Math.abs(totalMahadashaDays - 120 * yearLengthDays) < 0.00002,
      "the nine theoretical Mahadasha intervals must partition 120 selected years",
    );

    for (const item of result.periods) {
      const mdStart = Date.parse(item.mahadasha.theoreticalStartUtc);
      const mdEnd = Date.parse(item.mahadasha.theoreticalEndUtc);
      const mdDays = (mdEnd - mdStart) / DAY_MS;
      assert.ok(Math.abs(mdDays - item.mahadasha.fullYears * yearLengthDays) < 0.00002);

      for (const nested of [
        item.antardashaPeriods,
        item.pratyantardashaPeriods,
        item.sookshmaPeriods,
      ]) {
        assert.ok(nested.every((period) => period.yearLengthDays === yearLengthDays));
        nested.forEach(assertTimestampDurationMatches);
        const nestedDays = nested.reduce((sum, period) => sum + period.fullDurationDays, 0);
        assert.ok(Math.abs(nestedDays - mdDays) < 0.00002);
        assert.equal(nested[0].theoreticalStartUtc, item.mahadasha.theoreticalStartUtc);
        assert.equal(nested[nested.length - 1].theoreticalEndUtc, item.mahadasha.theoreticalEndUtc);
      }
    }
  }
});


const VIMSHOTTARI_LORDS = [
  "Ketu", "Venus", "Sun", "Moon", "Mars",
  "Rahu", "Jupiter", "Saturn", "Mercury",
] as const;

function expectedLordCycle(startLord: string): string[] {
  const start = VIMSHOTTARI_LORDS.indexOf(startLord as (typeof VIMSHOTTARI_LORDS)[number]);
  assert.notEqual(start, -1, `Unknown Vimshottari lord: ${startLord}`);
  return Array.from(
    { length: VIMSHOTTARI_LORDS.length },
    (_, offset) => VIMSHOTTARI_LORDS[(start + offset) % VIMSHOTTARI_LORDS.length],
  );
}

test("preserves the cyclic Vimshottari lord order at every nested level", () => {
  const result = calculateVimshottariFullTimeline({
    birthUtc,
    siderealMoonLongitudeDegrees: 0,
  });

  assert.deepEqual(
    result.periods.map((item) => item.mahadasha.lord),
    expectedLordCycle(result.startingLord),
  );

  for (const item of result.periods) {
    const mdLord = item.mahadasha.lord;
    const expectedAntardasha = expectedLordCycle(mdLord);
    assert.deepEqual(
      item.antardashaPeriods.map((period) => period.antardashaLord),
      expectedAntardasha,
    );

    for (const adLord of expectedAntardasha) {
      const pratyantardashas = item.pratyantardashaPeriods.filter(
        (period) => period.antardashaLord === adLord,
      );
      assert.deepEqual(
        pratyantardashas.map((period) => period.pratyantardashaLord),
        expectedLordCycle(adLord),
      );

      for (const pdLord of expectedLordCycle(adLord)) {
        const sookshmas = item.sookshmaPeriods.filter(
          (period) =>
            period.antardashaLord === adLord &&
            period.pratyantardashaLord === pdLord,
        );
        assert.deepEqual(
          sookshmas.map((period) => period.sookshmaLord),
          expectedLordCycle(pdLord),
        );
      }
    }
  }
});
