import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateGrahaConjunctionsResearch } from "./graha-conjunctions.research";

test("groups same-sign grahas and reports exact pairwise angular separations", () => {
  const result = calculateGrahaConjunctionsResearch([
    {graha:"sun",longitudeDegrees:359},
    {graha:"mars",longitudeDegrees:2},
    {graha:"moon",longitudeDegrees:40},
    {graha:"venus",longitudeDegrees:15},
  ], 11);
  assert.equal(result.releaseStatus,"research_only");
  assert.equal(result.conjunctions.length,1);
  assert.deepEqual(result.conjunctions[0].grahas,["sun","mars","venus"]);
  assert.equal(result.conjunctions[0].signIndex,11);
  assert.equal(result.conjunctions[0].wholeSignHouse,1);
  assert.equal(result.conjunctions[0].pairwiseSeparationsDegrees.length,3);
  assert.equal(result.conjunctions[0].pairwiseSeparationsDegrees[0].separationDegrees,3);
});

test("does not call cross-sign placements a conjunction even when close", () => {
  const result = calculateGrahaConjunctionsResearch([
    {graha:"mars",longitudeDegrees:29.9},
    {graha:"venus",longitudeDegrees:30.1},
  ], 0);
  assert.equal(result.conjunctions.length,0);
});

test("returns no conjunction for singleton signs and validates duplicate/invalid input", () => {
  assert.equal(calculateGrahaConjunctionsResearch([{graha:"sun",longitudeDegrees:0}]).conjunctions.length,0);
  assert.throws(() => calculateGrahaConjunctionsResearch([{graha:"sun",longitudeDegrees:1},{graha:"sun",longitudeDegrees:2}]),/Duplicate/);
  assert.throws(() => calculateGrahaConjunctionsResearch([{graha:"sun",longitudeDegrees:360}]),/normalized/);
  assert.throws(() => calculateGrahaConjunctionsResearch([],12),/Ascendant/);
});
