import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  calculatePanchangDaylightSegmentsResearch,
  resolvePanchangDayPeriodsResearch,
  type PanchangDayPeriodConvention,
} from "./panchang-daylight-segments.research";

const convention: PanchangDayPeriodConvention = {
  conventionId: "fixture-rahu-yama-gulika-v1",
  sourceReferenceIds: ["fixture:day-period-table"],
  segmentByWeekday: Object.fromEntries(Array.from({ length: 7 }, (_, weekday) => [
    weekday,
    {
      rahu_kaal: (weekday % 8) + 1,
      yamaganda: ((weekday + 2) % 8) + 1,
      gulika: ((weekday + 4) % 8) + 1,
    },
  ])),
};

test("divides sunrise-to-sunset into eight equal elapsed-time segments", () => {
  const result = calculatePanchangDaylightSegmentsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
  });
  assert.equal(result.segments.length, 8);
  assert.equal(result.segmentDurationMs, 90 * 60 * 1000);
  assert.equal(result.segments[0].startUtc, "2026-12-13T00:00:00.000Z");
  assert.equal(result.segments[0].endUtc, "2026-12-13T01:30:00.000Z");
  assert.equal(result.segments[7].endUtc, "2026-12-13T12:00:00.000Z");
  assert.ok(result.segments.every((segment) => segment.intervalSemantics === "[start,end)"));
  assert.equal(result.releaseStatus, "research_only");
});

test("resolves three named daylight periods using supplied weekday profile", () => {
  const result = resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention,
  });
  assert.equal(result.periods.rahu_kaal.segmentNumber, 1);
  assert.equal(result.periods.yamaganda.segmentNumber, 3);
  assert.equal(result.periods.gulika.segmentNumber, 5);
  assert.equal(result.periods.rahu_kaal.startUtc, "2026-12-13T00:00:00.000Z");
  assert.deepEqual(result.sourceReferenceIds, ["fixture:day-period-table"]);
  assert.equal(result.releaseStatus, "research_only");
});

test("rejects malformed instants, reversed daylight and invalid weekdays", () => {
  assert.throws(() => calculatePanchangDaylightSegmentsResearch({
    sunriseUtc: "2026-12-13T00:00:00",
    sunsetUtc: "2026-12-13T12:00:00Z",
  }), /explicit UTC offset/);
  assert.throws(() => calculatePanchangDaylightSegmentsResearch({
    sunriseUtc: "2026-12-13T12:00:00Z",
    sunsetUtc: "2026-12-13T00:00:00Z",
  }), /later than sunrise/);
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 7,
    convention,
  }), /Sunday=0 through Saturday=6/);
});

test("requires complete bounded convention data and valid segment indices", () => {
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention: { ...convention, segmentByWeekday: { ...convention.segmentByWeekday, 0: { ...convention.segmentByWeekday[0], rahu_kaal: 9 } } },
  }), /segment from 1 through 8/);
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention: { ...convention, segmentByWeekday: { ...convention.segmentByWeekday, 6: undefined as any } },
  }), /Every weekday/);
});

test("keeps absent source references visible without approving the result", () => {
  const result = resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 6,
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning: string) => warning.includes("No source reference")));
  assert.deepEqual(result.sourceReferenceIds, []);
  assert.equal(result.releaseStatus, "research_only");
});


test("rejects ISO timestamps whose date component would be normalized by JavaScript", () => {
  assert.throws(() => calculatePanchangDaylightSegmentsResearch({
    sunriseUtc: "2026-02-30T06:00:00Z",
    sunsetUtc: "2026-02-30T18:00:00Z",
  }), /real calendar date/);
});


test("requires exactly seven weekday rows and exact period keys", () => {
  const missingWeekday = { ...convention.segmentByWeekday };
  delete missingWeekday[6];
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention: { ...convention, segmentByWeekday: missingWeekday },
  }), /exactly weekday keys 0 through 6/);

  const extraPeriod = {
    ...convention.segmentByWeekday,
    0: { ...convention.segmentByWeekday[0], bonus_period: 1 },
  };
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention: { ...convention, segmentByWeekday: extraPeriod as any },
  }), /exactly Rahu Kaal, Yamaganda and Gulika/);
});

test("validates malformed rows for weekdays other than the selected day", () => {
  const malformed = {
    ...convention.segmentByWeekday,
    6: { ...convention.segmentByWeekday[6], rahu_kaal: 9 },
  };
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention: { ...convention, segmentByWeekday: malformed },
  }), /segment from 1 through 8/);
});

test("rejects duplicate day-period source references after trimming", () => {
  assert.throws(() => resolvePanchangDayPeriodsResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    weekdayIndex: 0,
    convention: { ...convention, sourceReferenceIds: ["source-a", " source-a "] },
  }), /unique after trimming/);
});
