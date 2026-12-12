import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateGrahaDrishtiResearch } from "./graha-drishti.research";

test("calculates universal seventh and special Mars Jupiter Saturn aspects", () => {
  const result = calculateGrahaDrishtiResearch([
    {planet:"mars",signIndex:0},{planet:"moon",signIndex:3},
    {planet:"jupiter",signIndex:1},{planet:"venus",signIndex:5},
    {planet:"saturn",signIndex:2},{planet:"sun",signIndex:8},
    {planet:"mercury",signIndex:11},
  ], 0);
  assert.ok(result.aspects.some(a => a.aspectingPlanet === "mars" && a.targetPlanet === "moon" && a.aspectHouseFromSource === 4));
  assert.ok(result.aspects.some(a => a.aspectingPlanet === "jupiter" && a.targetPlanet === "venus" && a.aspectHouseFromSource === 5));
  assert.ok(result.aspects.some(a => a.aspectingPlanet === "saturn" && a.targetPlanet === "mercury" && a.aspectHouseFromSource === 10));
  assert.ok(result.aspects.every(a => a.targetHouseFromLagna >= 1 && a.targetHouseFromLagna <= 12));
});

test("does not include self aspects and validates unique classical placements", () => {
  const result = calculateGrahaDrishtiResearch([{planet:"sun",signIndex:0}], 0);
  assert.deepEqual(result.aspects, []);
  assert.throws(() => calculateGrahaDrishtiResearch([{planet:"rahu" as never,signIndex:0}],0), /Unsupported planet/);
  assert.throws(() => calculateGrahaDrishtiResearch([{planet:"sun",signIndex:0},{planet:"sun",signIndex:1}],0), /Duplicate planet/);
  assert.throws(() => calculateGrahaDrishtiResearch([],12), /Ascendant sign/);
});
