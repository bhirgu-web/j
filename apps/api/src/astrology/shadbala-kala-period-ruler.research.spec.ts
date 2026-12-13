import { strict as assert } from "node:assert";
import { test } from "node:test";
import { aggregateKalaBalaResearch } from "./kala-bala.research";
import { calculateNathonnataBalaResearch, toKalaBalaNathonnataComponent, type NathonnataBalaConvention } from "./shadbala-nathonnata.research";
import { calculateTribhagaBalaResearch, toKalaBalaTribhagaComponent, type TribhagaBalaConvention } from "./shadbala-tribhaga.research";
import { calculatePakshaBalaResearch, toKalaBalaPakshaComponent, type PakshaBalaConvention } from "./shadbala-paksha.research";
import { calculateAyanaBalaResearch, toKalaBalaAyanaComponent, type AyanaBalaConvention } from "./shadbala-ayana.research";
import {
  calculateKalaPeriodRulerBalaResearch,
  toKalaBalaPeriodRulerComponent,
  type KalaPeriodRulerConvention,
} from "./shadbala-kala-period-ruler.research";

const convention: KalaPeriodRulerConvention = {
  conventionId: "fixture-kala-rulers-v1",
  sourceReferenceIds: ["fixture:kala-rulers"],
  scoresByRulerId: {
    "year-ruler-a": 12,
    "month-ruler-b": 24,
    "weekday-ruler-c": 36,
    "hora-ruler-d": 48,
  },
};

test("maps each supported time-ruler subcomponent to its supplied score", () => {
  const cases = [
    ["varsha", "year-ruler-a", 12],
    ["masa", "month-ruler-b", 24],
    ["vara", "weekday-ruler-c", 36],
    ["hora", "hora-ruler-d", 48],
  ] as const;
  for (const [component, rulerId, expected] of cases) {
    const result = calculateKalaPeriodRulerBalaResearch({ component, rulerId, convention });
    assert.equal(result.component, component);
    assert.equal(result.virupas, expected);
    assert.equal(result.releaseStatus, "research_only");
    const adapted = toKalaBalaPeriodRulerComponent(result);
    assert.equal(adapted.component, component);
    assert.equal(adapted.virupas, expected);
    assert.equal(adapted.algorithmId, result.algorithm);
  }
});

test("rejects unsupported components, unknown rulers and invalid convention values", () => {
  assert.throws(() => calculateKalaPeriodRulerBalaResearch({
    component: "paksha" as any, rulerId: "year-ruler-a", convention,
  }), /Only Varsha, Masa, Vara and Hora/);
  assert.throws(() => calculateKalaPeriodRulerBalaResearch({
    component: "varsha", rulerId: "missing-ruler", convention,
  }), /finite non-negative convention score/);
  assert.throws(() => calculateKalaPeriodRulerBalaResearch({
    component: "varsha", rulerId: "year-ruler-a",
    convention: { ...convention, scoresByRulerId: { ...convention.scoresByRulerId, "year-ruler-a": -1 } },
  }), /finite non-negative convention score/);
  assert.throws(() => calculateKalaPeriodRulerBalaResearch({
    component: "varsha", rulerId: "year-ruler-a",
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
  assert.throws(() => toKalaBalaPeriodRulerComponent(null as any), /valid research-only Kala period-ruler/);
});

test("preserves absent source provenance without upgrading release status", () => {
  const result = calculateKalaPeriodRulerBalaResearch({
    component: "vara", rulerId: "weekday-ruler-c",
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning: string) => warning.includes("No source reference")));
  assert.deepEqual(toKalaBalaPeriodRulerComponent(result).sourceReferenceIds, []);
});


test("time-ruler adapters compose with Nathonnata and Tribhaga in Kala Bala", () => {


  const ayanaConvention: AyanaBalaConvention = {
    conventionId: "fixture-ayana",
    sourceReferenceIds: ["fixture:ayana"],
    formulas: {
      sun: { offsetVirupas: 7, virupasPerDeclinationDegree: 0 },
      moon: { offsetVirupas: 7, virupasPerDeclinationDegree: 0 },
      mars: { offsetVirupas: 7, virupasPerDeclinationDegree: 0 },
      mercury: { offsetVirupas: 7, virupasPerDeclinationDegree: 0 },
      jupiter: { offsetVirupas: 7, virupasPerDeclinationDegree: 0 },
      venus: { offsetVirupas: 7, virupasPerDeclinationDegree: 0 },
      saturn: { offsetVirupas: 7, virupasPerDeclinationDegree: 0 },
    },
  };
  const pakshaConvention: PakshaBalaConvention = {
    conventionId: "fixture-paksha",
    sourceReferenceIds: ["fixture:paksha"],
    scores: {
      shukla: { sun: 5, moon: 10, mars: 15, mercury: 20, jupiter: 25, venus: 30, saturn: 35 },
      krishna: { sun: 35, moon: 30, mars: 25, mercury: 20, jupiter: 15, venus: 10, saturn: 5 },
    },
  };
  const nathonnataConvention: NathonnataBalaConvention = {
    conventionId: "fixture-nathonnata",
    sourceReferenceIds: ["fixture:nathonnata"],
    scores: {
      day: { sun: 10, moon: 20, mars: 30, mercury: 40, jupiter: 50, venus: 60, saturn: 70 },
      night: { sun: 70, moon: 60, mars: 50, mercury: 40, jupiter: 30, venus: 20, saturn: 10 },
    },
  };
  const tribhagaConvention: TribhagaBalaConvention = {
    conventionId: "fixture-tribhaga",
    sourceReferenceIds: ["fixture:tribhaga"],
    scores: {
      day_first: { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 },
      day_middle: { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 },
      day_last: { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 },
      night_first: { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 },
      night_middle: { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 },
      night_last: { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7 },
    },
  };
  const nathonnata = toKalaBalaNathonnataComponent(calculateNathonnataBalaResearch({
    planet: "sun", solarPeriod: "day", convention: nathonnataConvention,
  }));
  const tribhaga = toKalaBalaTribhagaComponent(calculateTribhagaBalaResearch({
    planet: "venus", solarSegment: "day_first", convention: tribhagaConvention,
  }));
  const varsha = toKalaBalaPeriodRulerComponent(calculateKalaPeriodRulerBalaResearch({
    component: "varsha", rulerId: "year-ruler-a", convention,
  }));
  const masa = toKalaBalaPeriodRulerComponent(calculateKalaPeriodRulerBalaResearch({
    component: "masa", rulerId: "month-ruler-b", convention,
  }));
  const vara = toKalaBalaPeriodRulerComponent(calculateKalaPeriodRulerBalaResearch({
    component: "vara", rulerId: "weekday-ruler-c", convention,
  }));
  const hora = toKalaBalaPeriodRulerComponent(calculateKalaPeriodRulerBalaResearch({
    component: "hora", rulerId: "hora-ruler-d", convention,
  }));
  const paksha = toKalaBalaPakshaComponent(calculatePakshaBalaResearch({
    planet: "sun", paksha: "shukla", convention: pakshaConvention,
  }));
  const ayana = toKalaBalaAyanaComponent(calculateAyanaBalaResearch({
    planet: "sun", declinationDegrees: 0, convention: ayanaConvention,
  }));
  const result = aggregateKalaBalaResearch([
    nathonnata, tribhaga, paksha,
    varsha, masa, vara, hora,
    ayana,
  ]);
  assert.equal(result.totalVirupas, 148);
  assert.equal(result.releaseStatus, "research_only");
});
