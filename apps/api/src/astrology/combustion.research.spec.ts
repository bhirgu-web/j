import { strict as assert } from "node:assert";
import { test } from "node:test";
import { evaluateCombustionResearch } from "./combustion.research";

const thresholds = {
  moon:{maxSeparationDegrees:12,conventionId:"fixture-moon-12-v1",sourceReferenceIds:["fixture:moon"]},
  mars:{maxSeparationDegrees:17,conventionId:"fixture-mars-17-v1",sourceReferenceIds:["fixture:mars"]},
};

test("evaluates angular separation with wraparound and supplied planet-specific orbs", () => {
  const result = evaluateCombustionResearch({
    sunLongitudeDegrees:359,
    placements:[{planet:"moon",longitudeDegrees:8},{planet:"mars",longitudeDegrees:20}],
    thresholds,
  });
  assert.equal(result.results[0].angularSeparationDegrees,9);
  assert.equal(result.results[0].status,"combust");
  assert.equal(result.results[1].angularSeparationDegrees,21);
  assert.equal(result.results[1].status,"not_combust");
  assert.equal(result.releaseStatus,"research_only");
});

test("leaves planets without a source-backed threshold unknown", () => {
  const result = evaluateCombustionResearch({
    sunLongitudeDegrees:100,
    placements:[{planet:"saturn",longitudeDegrees:101}],
    thresholds:{},
  });
  assert.equal(result.results[0].status,"unknown");
  assert.equal(result.results[0].thresholdDegrees,null);
  assert.deepEqual(result.results[0].sourceReferenceIds,[]);
});

test("rejects invalid threshold, duplicate planet and malformed longitudes", () => {
  assert.throws(() => evaluateCombustionResearch({sunLongitudeDegrees:0,placements:[{planet:"moon",longitudeDegrees:1}],thresholds:{moon:{maxSeparationDegrees:181,conventionId:"x",sourceReferenceIds:["x"]}}}), /between 0 and 180/);
  assert.throws(() => evaluateCombustionResearch({sunLongitudeDegrees:0,placements:[{planet:"moon",longitudeDegrees:1},{planet:"moon",longitudeDegrees:2}],thresholds}), /Duplicate/);
  assert.throws(() => evaluateCombustionResearch({sunLongitudeDegrees:0,placements:[{planet:"mars",longitudeDegrees:Number.NaN}],thresholds}), /longitude/);
  assert.throws(() => evaluateCombustionResearch({sunLongitudeDegrees:0,placements:[{planet:"moon",longitudeDegrees:1}],thresholds:{moon:{maxSeparationDegrees:5,conventionId:" ",sourceReferenceIds:["x"]}}}), /conventionId/);
});
