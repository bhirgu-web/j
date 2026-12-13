import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  resolveChoghadiyaResearch,
  type ChoghadiyaConvention,
} from "./panchang-choghadiya.research";

const sequence = Array.from({ length: 8 }, (_, index) => ({
  name: `period-${index + 1}`,
  nature: (["auspicious", "inauspicious", "mixed", "neutral"] as const)[index % 4],
}));
const convention: ChoghadiyaConvention = {
  conventionId: "fixture-choghadiya-v1",
  sourceReferenceIds: ["fixture:choghadiya"],
  daySequenceByWeekday: Object.fromEntries(Array.from({ length: 7 }, (_, day) => [day, sequence])),
  nightSequenceByWeekday: Object.fromEntries(Array.from({ length: 7 }, (_, day) => [day, [...sequence].reverse()])),
};

test("resolves eight equal day and night periods with explicit weekday profiles", () => {
  const result = resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention,
  });
  assert.equal(result.day.length, 8);
  assert.equal(result.night.length, 8);
  assert.equal(result.day[0].name, "period-1");
  assert.equal(result.night[0].name, "period-8");
  assert.equal(result.day[0].durationMs, 90 * 60 * 1000);
  assert.equal(result.night[0].durationMs, 90 * 60 * 1000);
  assert.equal(result.day[7].endUtc, "2026-12-13T12:00:00.000Z");
  assert.equal(result.night[7].endUtc, "2026-12-14T00:00:00.000Z");
  assert.equal(result.releaseStatus, "research_only");
  assert.deepEqual(result.sourceReferenceIds, ["fixture:choghadiya"]);
});

test("keeps day and night weekday selection independent", () => {
  const result = resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 1,
    convention,
  });
  assert.equal(result.dayWeekdayIndex, 0);
  assert.equal(result.nightWeekdayIndex, 1);
});

test("rejects invalid chronological boundaries and weekday indices", () => {
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T12:00:00Z",
    sunsetUtc: "2026-12-13T00:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention,
  }), /sunrise < sunset < nextSunrise/);
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 7,
    nightWeekdayIndex: 0,
    convention,
  }), /Sunday=0 through Saturday=6/);
});

test("rejects incomplete sequences and malformed provenance", () => {
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention: { ...convention, daySequenceByWeekday: { ...convention.daySequenceByWeekday, 0: sequence.slice(0, 7) } },
  }), /exactly eight/);
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention: { ...convention, sourceReferenceIds: [" "] },
  }), /sourceReferenceIds/);
});


test("rejects ISO timestamps whose date component would be normalized by JavaScript", () => {
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-02-30T06:00:00Z",
    sunsetUtc: "2026-02-30T18:00:00Z",
    nextSunriseUtc: "2026-03-01T06:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention,
  }), /real calendar date/);
});


test("requires complete seven-day day and night profiles, not only the selected weekday", () => {
  const missingDay = { ...convention.daySequenceByWeekday };
  delete missingDay[6];
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention: { ...convention, daySequenceByWeekday: missingDay },
  }), /exactly weekday keys 0 through 6/);

  const missingNight = { ...convention.nightSequenceByWeekday };
  delete missingNight[5];
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention: { ...convention, nightSequenceByWeekday: missingNight },
  }), /exactly weekday keys 0 through 6/);
});

test("validates every weekday sequence, including currently unselected weekdays", () => {
  const malformed = { ...convention.daySequenceByWeekday, 6: sequence.slice(0, 7) };
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention: { ...convention, daySequenceByWeekday: malformed },
  }), /exactly eight/);
});

test("rejects duplicate Choghadiya source references after trimming", () => {
  assert.throws(() => resolveChoghadiyaResearch({
    sunriseUtc: "2026-12-13T00:00:00Z",
    sunsetUtc: "2026-12-13T12:00:00Z",
    nextSunriseUtc: "2026-12-14T00:00:00Z",
    dayWeekdayIndex: 0,
    nightWeekdayIndex: 0,
    convention: { ...convention, sourceReferenceIds: ["source-a", " source-a "] },
  }), /unique after trimming/);
});
