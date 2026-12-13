import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateNaisargikaBalaResearch, toShadbalaNaisargikaComponentValue } from "./shadbala-naisargika.research";

test("returns the seven classical natural-strength values in descending order", () => {
  const planets = ["sun","moon","venus","jupiter","mercury","mars","saturn"] as const;
  const values = planets.map(planet => calculateNaisargikaBalaResearch(planet).virupas);
  assert.equal(values[0],60);
  assert.ok(values.every((value,index)=>index===0||value<values[index-1]));
  assert.ok(values.every(value=>value>0&&value<=60));
  assert.equal(calculateNaisargikaBalaResearch("saturn").virupas,60/7);
  assert.equal(calculateNaisargikaBalaResearch("mars").virupas,120/7);
});

test("keeps Naisargika Bala explicitly research-only and unapproved", () => {
  const result=calculateNaisargikaBalaResearch("sun");
  assert.equal(result.releaseStatus,"research_only");
  assert.deepEqual(result.sourceReferenceIds,[]);
  assert.ok(result.warnings.length>0);
  assert.equal(result.componentValue.virupas,result.virupas);
  assert.equal(result.componentValue.algorithmId,result.algorithm);
  assert.deepEqual(result.componentValue.sourceReferenceIds,[]);
});


test("adapts Naisargika Bala into Shadbala and keeps absent source provenance", () => {
  const result = calculateNaisargikaBalaResearch("sun");
  const adapted = toShadbalaNaisargikaComponentValue(result);
  assert.equal(adapted.virupas, result.virupas);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.deepEqual(adapted.sourceReferenceIds, []);
  assert.ok(adapted.warnings?.some((warning: string) => warning.includes("No source reference")));
  assert.throws(() => toShadbalaNaisargikaComponentValue(null as any), /valid research-only Naisargika/);
});
