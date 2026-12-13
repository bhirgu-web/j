import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateHoraVargaResearch } from "./varga-hora.research";
import { calculateDrekkanaResearch } from "./varga-drekkana.research";
import { calculateChaturthamsaResearch } from "./varga-chaturthamsa.research";

test("D2 Hora switches exactly at 15 degrees without early promotion", () => {
  const before = calculateHoraVargaResearch(1, 15 - 1e-11);
  const exact = calculateHoraVargaResearch(1, 15);
  assert.equal(before.segment, "first");
  assert.equal(exact.segment, "second");
});

test("D3 Drekkana preserves all exact 10-degree half-open boundaries", () => {
  for (const [index, boundary] of [10, 20].entries()) {
    assert.equal(calculateDrekkanaResearch(1, boundary - 1e-11).segment, index + 1);
    assert.equal(calculateDrekkanaResearch(1, boundary).segment, index + 2);
  }
});

test("D4 Chaturthamsa preserves all exact 7.5-degree half-open boundaries", () => {
  for (const [index, boundary] of [7.5, 15, 22.5].entries()) {
    assert.equal(calculateChaturthamsaResearch(1, boundary - 1e-11).segment, index + 1);
    assert.equal(calculateChaturthamsaResearch(1, boundary).segment, index + 2);
  }
});
