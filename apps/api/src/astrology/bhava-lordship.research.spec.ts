import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateBhavaLordshipResearch } from "./bhava-lordship.research";

test("maps twelve whole-sign houses to classical sign lords and occupants", () => {
  const result = calculateBhavaLordshipResearch(0, [
    {graha:"sun",longitudeDegrees:15},
    {graha:"moon",longitudeDegrees:45},
    {graha:"mars",longitudeDegrees:75},
    {graha:"rahu",longitudeDegrees:195},
  ]);
  assert.equal(result.releaseStatus,"research_only");
  assert.equal(result.houses.length,12);
  assert.deepEqual(result.houses.slice(0,4).map(h=>h.lord),["mars","venus","mercury","moon"]);
  assert.deepEqual(result.houses[0].occupants,["sun"]);
  assert.deepEqual(result.houses[1].occupants,["moon"]);
  assert.deepEqual(result.houses[6].occupants,["rahu"]);
  assert.equal(result.houses[0].lordPlacedHouse,3);
});

test("all ascendant signs preserve cyclic sign and house lord mapping", () => {
  for (let asc=0;asc<12;asc++) {
    const result=calculateBhavaLordshipResearch(asc,[]);
    assert.equal(result.houses[0].signIndex,asc);
    assert.equal(result.houses[11].signIndex,(asc+11)%12);
    assert.equal(result.houses[0].house,1);
    assert.equal(result.houses[11].house,12);
  }
});

test("rejects invalid ascendant, duplicate graha and unnormalized longitude", () => {
  assert.throws(()=>calculateBhavaLordshipResearch(12,[]),/Ascendant/);
  assert.throws(()=>calculateBhavaLordshipResearch(0,[{graha:"sun",longitudeDegrees:1},{graha:"sun",longitudeDegrees:2}]),/Duplicate/);
  assert.throws(()=>calculateBhavaLordshipResearch(0,[{graha:"sun",longitudeDegrees:360}]),/normalized/);
});
