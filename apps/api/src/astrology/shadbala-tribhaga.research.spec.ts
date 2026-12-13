import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  calculateTribhagaBalaResearch,
  toKalaBalaTribhagaComponent,
  type TribhagaBalaConvention,
} from "./shadbala-tribhaga.research";

const convention: TribhagaBalaConvention = {
  conventionId: "fixture-tribhaga-v1",
  sourceReferenceIds: ["fixture:tribhaga"],
  scores: {
    day_first: { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 },
    day_middle: { sun: 11, moon: 12, mars: 13, mercury: 14, jupiter: 15, venus: 16, saturn: 17 },
    day_last: { sun: 21, moon: 22, mars: 23, mercury: 24, jupiter: 25, venus: 26, saturn: 27 },
    night_first: { sun: 31, moon: 32, mars: 33, mercury: 34, jupiter: 35, venus: 36, saturn: 37 },
    night_middle: { sun: 41, moon: 42, mars: 43, mercury: 44, jupiter: 45, venus: 46, saturn: 47 },
    night_last: { sun: 51, moon: 52, mars: 53, mercury: 54, jupiter: 55, venus: 56, saturn: 57 },
  },
};

test("selects the correct planet score for each supplied solar third", () => {
  const first = calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first", convention,
  });
  const nightLast = calculateTribhagaBalaResearch({
    planet: "saturn", solarSegment: "night_last", convention,
  });
  assert.equal(first.virupas, 1);
  assert.equal(nightLast.virupas, 57);
  assert.equal(first.releaseStatus, "research_only");
  assert.deepEqual(first.sourceReferenceIds, ["fixture:tribhaga"]);
});

test("rejects unsupported planet, segment and malformed score rows", () => {
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "rahu" as any, solarSegment: "day_first", convention,
  }), /supported classical Shadbala planet/);
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "sunrise" as any, convention,
  }), /supported day\/night third/);
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first",
    convention: { ...convention, scores: { ...convention.scores, night_last: undefined as any } },
  }), /complete planet score row/);
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first",
    convention: { ...convention, scores: { ...convention.scores, day_middle: { ...convention.scores.day_middle, moon: -1 } } },
  }), /finite and non-negative/);
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first",
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
});

test("adapts the result into the Kala Bala aggregation contract", () => {
  const result = calculateTribhagaBalaResearch({
    planet: "venus", solarSegment: "night_middle", convention,
  });
  const component = toKalaBalaTribhagaComponent(result);
  assert.equal(component.component, "tribhaga");
  assert.equal(component.virupas, result.virupas);
  assert.equal(component.algorithmId, result.algorithm);
  assert.equal(component.conventionId, convention.conventionId);
  assert.deepEqual(component.sourceReferenceIds, convention.sourceReferenceIds);
  assert.throws(() => toKalaBalaTribhagaComponent(null as any), /valid research-only Tribhaga/);
});

test("keeps missing source provenance explicit", () => {
  const result = calculateTribhagaBalaResearch({
    planet: "moon", solarSegment: "day_middle",
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning: string) => warning.includes("No source reference")));
  assert.deepEqual(toKalaBalaTribhagaComponent(result).sourceReferenceIds, []);
});


test("requires exact segment and planet keys, rejecting extras", () => {
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first",
    convention: { ...convention, scores: { ...convention.scores, extra: convention.scores.day_first } as any },
  }), /Exactly the six supported/);
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first",
    convention: {
      ...convention,
      scores: { ...convention.scores, day_middle: { ...convention.scores.day_middle, ketu: 0 } as any },
    },
  }), /exactly the seven classical planets/);
});

test("rejects duplicate source IDs and array-shaped score rows", () => {
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first",
    convention: { ...convention, sourceReferenceIds: ["src:x", "src:x"] },
  }), /must not contain duplicates/);
  assert.throws(() => calculateTribhagaBalaResearch({
    planet: "sun", solarSegment: "day_first",
    convention: {
      ...convention,
      scores: { ...convention.scores, night_last: [1, 2, 3] as any },
    },
  }), /complete planet score row/);
});
