import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateKalaBalaResearch } from "./kala-bala.research";
import {
  calculateNathonnataBalaResearch,
  toKalaBalaNathonnataComponent,
  type NathonnataBalaConvention,
} from "./shadbala-nathonnata.research";

const convention: NathonnataBalaConvention = {
  conventionId: "fixture-nathonnata-v1",
  sourceReferenceIds: ["fixture:nathonnata"],
  scores: {
    day: { sun: 10, moon: 20, mars: 30, mercury: 40, jupiter: 50, venus: 60, saturn: 70 },
    night: { sun: 70, moon: 60, mars: 50, mercury: 40, jupiter: 30, venus: 20, saturn: 10 },
  },
};

test("selects the supplied day/night score for the selected planet", () => {
  const daySun = calculateNathonnataBalaResearch({
    planet: "sun", solarPeriod: "day", convention,
  });
  const nightSun = calculateNathonnataBalaResearch({
    planet: "sun", solarPeriod: "night", convention,
  });
  assert.equal(daySun.virupas, 10);
  assert.equal(nightSun.virupas, 70);
  assert.equal(daySun.releaseStatus, "research_only");
  assert.deepEqual(daySun.sourceReferenceIds, ["fixture:nathonnata"]);
});

test("rejects invalid planet, solar period and incomplete or negative score tables", () => {
  assert.throws(() => calculateNathonnataBalaResearch({
    planet: "rahu" as any, solarPeriod: "day", convention,
  }), /supported classical Shadbala planet/);
  assert.throws(() => calculateNathonnataBalaResearch({
    planet: "sun", solarPeriod: "dawn" as any, convention,
  }), /day or night/);
  assert.throws(() => calculateNathonnataBalaResearch({
    planet: "sun", solarPeriod: "day",
    convention: { ...convention, scores: { ...convention.scores, night: { ...convention.scores.night, saturn: -1 } } },
  }), /finite and non-negative/);
  assert.throws(() => calculateNathonnataBalaResearch({
    planet: "sun", solarPeriod: "day",
    convention: { ...convention, scores: { ...convention.scores, day: { ...convention.scores.day, moon: Number.NaN } } },
  }), /finite and non-negative/);
  assert.throws(() => calculateNathonnataBalaResearch({
    planet: "sun", solarPeriod: "day",
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
});

test("adapts the result to the Kala Bala aggregation contract", () => {
  const result = calculateNathonnataBalaResearch({
    planet: "jupiter", solarPeriod: "night", convention,
  });
  const component = toKalaBalaNathonnataComponent(result);
  assert.equal(component.component, "nathonnata");
  assert.equal(component.virupas, result.virupas);
  assert.equal(component.algorithmId, result.algorithm);
  assert.equal(component.conventionId, convention.conventionId);
  assert.deepEqual(component.sourceReferenceIds, convention.sourceReferenceIds);
  assert.throws(() => toKalaBalaNathonnataComponent(null as any), /valid research-only Nathonnata/);
});

test("preserves missing source provenance as a research warning", () => {
  const result = calculateNathonnataBalaResearch({
    planet: "moon",
    solarPeriod: "night",
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning: string) => warning.includes("No source reference")));
  assert.deepEqual(toKalaBalaNathonnataComponent(result).sourceReferenceIds, []);
});


test("Nathonnata adapter output is accepted by complete Kala Bala aggregation", () => {
  const nathonnata = toKalaBalaNathonnataComponent(
    calculateNathonnataBalaResearch({ planet: "moon", solarPeriod: "day", convention }),
  );
  const result = aggregateKalaBalaResearch([
    nathonnata,
    { component: "paksha", virupas: 1, algorithmId: "fixture-paksha", conventionId: "fixture-kala", sourceReferenceIds: ["fixture:paksha"] },
    { component: "tribhaga", virupas: 2, algorithmId: "fixture-tribhaga", conventionId: "fixture-kala", sourceReferenceIds: ["fixture:tribhaga"] },
    { component: "varsha", virupas: 3, algorithmId: "fixture-varsha", conventionId: "fixture-kala", sourceReferenceIds: ["fixture:varsha"] },
    { component: "masa", virupas: 4, algorithmId: "fixture-masa", conventionId: "fixture-kala", sourceReferenceIds: ["fixture:masa"] },
    { component: "vara", virupas: 5, algorithmId: "fixture-vara", conventionId: "fixture-kala", sourceReferenceIds: ["fixture:vara"] },
    { component: "hora", virupas: 6, algorithmId: "fixture-hora", conventionId: "fixture-kala", sourceReferenceIds: ["fixture:hora"] },
    { component: "ayana", virupas: 7, algorithmId: "fixture-ayana", conventionId: "fixture-kala", sourceReferenceIds: ["fixture:ayana"] },
  ]);
  assert.equal(result.components.find((item) => item.component === "nathonnata")?.virupas, nathonnata.virupas);
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.totalVirupas, 48);
});
