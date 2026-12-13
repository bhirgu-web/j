import { strict as assert } from "node:assert";
import { test } from "node:test";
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
