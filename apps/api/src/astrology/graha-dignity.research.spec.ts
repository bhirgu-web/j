import { strict as assert } from "node:assert";
import { test } from "node:test";
import { classifyGrahaDignity } from "./graha-dignity.research";

test("classifies exalted and debilitated signs for all seven classical planets", () => {
  const pairs = [
    ["sun",0,6],["moon",1,7],["mars",9,3],["mercury",5,11],
    ["jupiter",3,9],["venus",11,5],["saturn",6,0],
  ] as const;
  for (const [planet, exalted, debilitated] of pairs) {
    assert.equal(classifyGrahaDignity(planet, exalted).status, "exalted");
    assert.equal(classifyGrahaDignity(planet, debilitated).status, "debilitated");
  }
});

test("classifies domicile signs and explicitly leaves node dignity unsupported", () => {
  assert.equal(classifyGrahaDignity("mars", 7).status, "own_sign");
  assert.equal(classifyGrahaDignity("saturn", 10).status, "own_sign");
  assert.equal(classifyGrahaDignity("sun", 1).status, "other_sign");
  assert.throws(() => classifyGrahaDignity("rahu" as never, 0), /Unsupported classical planet/);
  assert.throws(() => classifyGrahaDignity("sun", 12), /Sign index/);
});
