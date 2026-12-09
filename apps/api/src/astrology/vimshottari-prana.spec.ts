import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariPranaForSookshma, calculateVimshottariPranaPreview } from "./vimshottari-prana";
import { calculateVimshottariBirthPreview } from "./vimshottari-birth-preview";
import { calculateVimshottariFullTimeline } from "./vimshottari-full-timeline";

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


test("applies each Prana lord's exact 120-year proportion and rejects invalid clipping", () => {
  const result = calculateVimshottariPranaPreview(input);
  const yearsByLord: Record<string, number> = {
    Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7,
    Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17,
  };
  for (const period of result.periods) {
    const actualDays = (
      Date.parse(period.theoreticalEndUtc) - Date.parse(period.theoreticalStartUtc)
    ) / 86_400_000;
    assert.ok(Math.abs(actualDays - 10 * yearsByLord[period.pranaLord] / 120) < 1e-8);
    assert.ok(Math.abs(period.fullDurationDays - actualDays) < 1e-8);
  }

  assert.throws(() => calculateVimshottariPranaPreview({
    ...input,
    clipStartUtc: "not-a-date",
    clipEndUtc: input.sookshmaEndUtc,
  }));
  assert.throws(() => calculateVimshottariPranaPreview({
    ...input,
    clipStartUtc: input.sookshmaEndUtc,
    clipEndUtc: input.sookshmaStartUtc,
  }));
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
  assert.equal(result.periods[0].theoreticalStartUtc, expected.periods[0].theoreticalStartUtc);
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
  assert.ok(result.periods.every((period) =>
    Date.parse(period.theoreticalStartUtc) >= Date.parse(sookshma.theoreticalStartUtc) &&
    Date.parse(period.theoreticalEndUtc) <= Date.parse(sookshma.theoreticalEndUtc)
  ));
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


test("keeps every theoretical Prana interval inside its parent Sookshma for both year conventions", () => {
  for (const yearLengthDays of [360, 365.25] as const) {
    const birthUtc = "2000-01-01T12:00:00.000Z";
    const birthPreview = calculateVimshottariBirthPreview({
      birthUtc,
      siderealMoonLongitudeDegrees: (360 / 27) / 2,
      yearLengthDays,
    });

    assert.equal(birthPreview.yearLengthDays, yearLengthDays);
    assert.ok(birthPreview.sookshmaPeriods.length > 1);

    // Include the birth-clipped first Sookshma and a later, fully visible one.
    for (const sookshma of [
      birthPreview.sookshmaPeriods[0],
      birthPreview.sookshmaPeriods[Math.min(12, birthPreview.sookshmaPeriods.length - 1)],
    ]) {
      const result = calculateVimshottariPranaForSookshma(sookshma, {
        clipStartUtc: sookshma.theoreticalStartUtc,
        clipEndUtc: sookshma.theoreticalEndUtc,
      });
      assert.equal(result.yearLengthDays, yearLengthDays);
      assert.equal(result.periods.length, 9);
      assert.equal(result.periods[0].theoreticalStartUtc, sookshma.theoreticalStartUtc);
      assert.equal(result.periods[result.periods.length - 1].theoreticalEndUtc, sookshma.theoreticalEndUtc);

      const parentStart = Date.parse(sookshma.theoreticalStartUtc);
      const parentEnd = Date.parse(sookshma.theoreticalEndUtc);
      for (let index = 0; index < result.periods.length; index++) {
        const prana = result.periods[index];
        const theoreticalStart = Date.parse(prana.theoreticalStartUtc);
        const theoreticalEnd = Date.parse(prana.theoreticalEndUtc);
        assert.ok(theoreticalStart >= parentStart, "Prana starts before its parent Sookshma");
        assert.ok(theoreticalEnd <= parentEnd, "Prana ends after its parent Sookshma");
        assert.ok(theoreticalEnd > theoreticalStart);
        assert.equal(prana.yearLengthDays, yearLengthDays);
        if (index > 0) {
          assert.equal(theoreticalStart, Date.parse(result.periods[index - 1].theoreticalEndUtc));
        }
      }

      const fullDuration = result.periods.reduce((sum, period) => sum + period.fullDurationDays, 0);
      const parentDuration = (parentEnd - parentStart) / 86_400_000;
      assert.ok(Math.abs(fullDuration - parentDuration) < 0.00002);

      // Visible output from the default adapter must never escape the visible parent.
      const visible = calculateVimshottariPranaForSookshma(sookshma);
      assert.ok(visible.periods.every((period) =>
        Date.parse(period.startUtc) >= Date.parse(sookshma.startUtc) &&
        Date.parse(period.endUtc) <= Date.parse(sookshma.endUtc) &&
        Date.parse(period.startUtc) >= Date.parse(period.theoreticalStartUtc) &&
        Date.parse(period.endUtc) <= Date.parse(period.theoreticalEndUtc)
      ));
    }
  }
});


test("integrates on-demand Prana with every Sookshma period across all nine full Mahadashas and both year conventions", () => {
  for (const yearLengthDays of [360, 365.25] as const) {
    const timeline = calculateVimshottariFullTimeline({
      birthUtc: "2000-01-01T12:00:00.000Z",
      siderealMoonLongitudeDegrees: 0,
      yearLengthDays,
    });

    assert.equal(timeline.yearLengthDays, yearLengthDays);
    assert.equal(timeline.periods.length, 9);

    for (const md of timeline.periods) {
      assert.ok(md.sookshmaPeriods.every((period) => period.yearLengthDays === yearLengthDays));
      // Exercise every Sookshma interval, not only sampled positions.
      for (const sookshma of md.sookshmaPeriods) {
        const result = calculateVimshottariPranaForSookshma(sookshma);
        assert.equal(result.releaseStatus, "research_only");
        assert.equal(result.yearLengthDays, yearLengthDays);
        assert.equal(result.periods.length, 9);
        const vimshottariOrder = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
        const startLordIndex = vimshottariOrder.indexOf(sookshma.sookshmaLord);
        assert.deepEqual(
          result.periods.map((period) => period.pranaLord),
          Array.from({ length: 9 }, (_, offset) => vimshottariOrder[(startLordIndex + offset) % 9]),
        );
        assert.ok(result.periods.every((period) =>
          period.mahadashaLord === md.mahadasha.lord &&
          period.antardashaLord === sookshma.antardashaLord &&
          period.pratyantardashaLord === sookshma.pratyantardashaLord &&
          period.sookshmaLord === sookshma.sookshmaLord
        ));
        assert.equal(result.periods[0].theoreticalStartUtc, sookshma.theoreticalStartUtc);
        assert.equal(result.periods[result.periods.length - 1].theoreticalEndUtc, sookshma.theoreticalEndUtc);

        const parentStart = Date.parse(sookshma.theoreticalStartUtc);
        const parentEnd = Date.parse(sookshma.theoreticalEndUtc);
        let totalDays = 0;
        for (let childIndex = 0; childIndex < result.periods.length; childIndex++) {
          const child = result.periods[childIndex];
          const childStart = Date.parse(child.theoreticalStartUtc);
          const childEnd = Date.parse(child.theoreticalEndUtc);
          assert.ok(childStart >= parentStart);
          assert.ok(childEnd <= parentEnd);
          assert.ok(childEnd > childStart);
          assert.equal(child.yearLengthDays, yearLengthDays);
          totalDays += child.fullDurationDays;
          if (childIndex > 0) {
            assert.equal(childStart, Date.parse(result.periods[childIndex - 1].theoreticalEndUtc));
          }
        }
        assert.ok(Math.abs(totalDays - (parentEnd - parentStart) / 86_400_000) < 0.00002);

        const visible = calculateVimshottariPranaForSookshma(sookshma);
        assert.ok(visible.periods.every((child) =>
          Date.parse(child.startUtc) >= Date.parse(sookshma.startUtc) &&
          Date.parse(child.endUtc) <= Date.parse(sookshma.endUtc) &&
          Date.parse(child.startUtc) >= Date.parse(child.theoreticalStartUtc) &&
          Date.parse(child.endUtc) <= Date.parse(child.theoreticalEndUtc)
        ));
      }
    }
  }
});


test("preserves Prana lord order and exact parent boundaries across all supported year conventions", () => {
  const yearLengths = [360, 365.25, 365.2425, 365.25636] as const;
  const lords = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
  for (const yearLengthDays of yearLengths) {
    const birth = calculateVimshottariBirthPreview({
      birthUtc: "2000-01-01T12:00:00.000Z",
      siderealMoonLongitudeDegrees: (360 / 27) / 2,
      yearLengthDays,
    });
    const sookshma = birth.sookshmaPeriods[0];
    const result = calculateVimshottariPranaForSookshma(sookshma, {
      clipStartUtc: sookshma.theoreticalStartUtc,
      clipEndUtc: sookshma.theoreticalEndUtc,
    });

    assert.equal(result.yearLengthDays, yearLengthDays);
    assert.equal(result.periods.length, 9);
    const lordStart = lords.indexOf(sookshma.sookshmaLord);
    assert.deepEqual(
      result.periods.map((period) => period.pranaLord),
      Array.from({ length: 9 }, (_, offset) => lords[(lordStart + offset) % 9]),
    );
    assert.equal(result.periods[0].theoreticalStartUtc, sookshma.theoreticalStartUtc);
    assert.equal(result.periods[0].startUtc, sookshma.theoreticalStartUtc);
    assert.equal(result.periods[8].theoreticalEndUtc, sookshma.theoreticalEndUtc);
    assert.equal(result.periods[8].endUtc, sookshma.theoreticalEndUtc);

    for (let index = 0; index < result.periods.length; index++) {
      const child = result.periods[index];
      assert.equal(child.yearLengthDays, yearLengthDays);
      assert.ok(Date.parse(child.theoreticalStartUtc) >= Date.parse(sookshma.theoreticalStartUtc));
      assert.ok(Date.parse(child.theoreticalEndUtc) <= Date.parse(sookshma.theoreticalEndUtc));
      assert.ok(Date.parse(child.theoreticalEndUtc) > Date.parse(child.theoreticalStartUtc));
      if (index > 0) {
        assert.equal(child.theoreticalStartUtc, result.periods[index - 1].theoreticalEndUtc);
      }
    }
    const childTotal = result.periods.reduce((sum, period) => sum + period.fullDurationDays, 0);
    const parentDays = (
      Date.parse(sookshma.theoreticalEndUtc) - Date.parse(sookshma.theoreticalStartUtc)
    ) / 86_400_000;
    assert.ok(Math.abs(childTotal - parentDays) < 0.00002);
  }
});


test("integrates Prana across every Mahadasha at boundary and interior Sookshma samples for all year conventions", () => {
  const yearLengths = [360, 365.25, 365.2425, 365.25636] as const;
  for (const yearLengthDays of yearLengths) {
    const timeline = calculateVimshottariFullTimeline({
      birthUtc: "2000-01-01T12:00:00.000Z",
      siderealMoonLongitudeDegrees: 0,
      yearLengthDays,
    });

    for (const md of timeline.periods) {
      const candidates = [
        md.sookshmaPeriods[0],
        md.sookshmaPeriods[Math.floor(md.sookshmaPeriods.length / 2)],
        md.sookshmaPeriods[md.sookshmaPeriods.length - 1],
      ];
      for (const sookshma of candidates) {
        const result = calculateVimshottariPranaForSookshma(sookshma, {
          clipStartUtc: sookshma.theoreticalStartUtc,
          clipEndUtc: sookshma.theoreticalEndUtc,
        });
        assert.equal(result.yearLengthDays, yearLengthDays);
        assert.equal(result.periods.length, 9);
        assert.equal(result.periods[0].theoreticalStartUtc, sookshma.theoreticalStartUtc);
        assert.equal(result.periods[8].theoreticalEndUtc, sookshma.theoreticalEndUtc);
        assert.ok(result.periods.every((period) =>
          period.mahadashaLord === md.mahadasha.lord &&
          period.yearLengthDays === yearLengthDays &&
          Date.parse(period.theoreticalStartUtc) >= Date.parse(sookshma.theoreticalStartUtc) &&
          Date.parse(period.theoreticalEndUtc) <= Date.parse(sookshma.theoreticalEndUtc)
        ));
        for (let index = 1; index < result.periods.length; index++) {
          assert.equal(
            result.periods[index].theoreticalStartUtc,
            result.periods[index - 1].theoreticalEndUtc,
          );
        }
        const childDays = result.periods.reduce((sum, period) => sum + period.fullDurationDays, 0);
        const parentDays = (
          Date.parse(sookshma.theoreticalEndUtc) -
          Date.parse(sookshma.theoreticalStartUtc)
        ) / 86_400_000;
        assert.ok(Math.abs(childDays - parentDays) < 0.00002);
      }
    }
  }
});
