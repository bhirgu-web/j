import { strict as assert } from "node:assert";
import { test } from "node:test";
import { classifyGeoNamesLocalityType } from "./geonames-locality";

test("does not infer city or town from populated-place administrative-seat feature codes", () => {
  for (const code of ["PPL", "PPLL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC", "PPLG"]) {
    assert.equal(classifyGeoNamesLocalityType(code), "other", code);
  }
});
