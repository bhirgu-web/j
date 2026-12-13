import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateSaptamsaResearch, SAPTAMSA_SEGMENT_DEGREES } from "./varga-saptamsa.research";
import { calculateDasamsaResearch, DASAMSA_SEGMENT_DEGREES } from "./varga-dasamsa.research";
import { calculateDwadasamsaResearch, DWADASAMSA_SEGMENT_DEGREES } from "./varga-dwadasamsa.research";
import { calculateShodasamsaResearch, SHODASAMSA_SEGMENT_DEGREES } from "./varga-shodasamsa.research";
import { calculateVimsamsaResearch, VIMSAMSA_SEGMENT_DEGREES } from "./varga-vimsamsa.research";
import { calculateChaturvimsamsaResearch, CHATURVIMSAMSA_SEGMENT_DEGREES } from "./varga-chaturvimsamsa.research";
import { calculateBhamsaResearch, BHAMSA_SEGMENT_DEGREES } from "./varga-bhamsa.research";
import { calculateKhavedamsaResearch, KHAVEDAMSA_SEGMENT_DEGREES } from "./varga-khavedamsa.research";

type Mapping = { segment: number; degree: number };
const cases: Array<{
  name: string; count: number; width: number;
  calculate: (sign: number, degree: number) => Mapping;
}> = [
  { name: "D7", count: 7, width: SAPTAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateSaptamsaResearch(s,d); return {segment:r.segment,degree:r.saptamsaDegree}; } },
  { name: "D10", count: 10, width: DASAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateDasamsaResearch(s,d); return {segment:r.segment,degree:r.dasamsaDegree}; } },
  { name: "D12", count: 12, width: DWADASAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateDwadasamsaResearch(s,d); return {segment:r.segment,degree:r.dwadasamsaDegree}; } },
  { name: "D16", count: 16, width: SHODASAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateShodasamsaResearch(s,d); return {segment:r.segment,degree:r.shodasamsaDegree}; } },
  { name: "D20", count: 20, width: VIMSAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateVimsamsaResearch(s,d); return {segment:r.segment,degree:r.vimsamsaDegree}; } },
  { name: "D24", count: 24, width: CHATURVIMSAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateChaturvimsamsaResearch(s,d); return {segment:r.segment,degree:r.chaturvimsamsaDegree}; } },
  { name: "D27", count: 27, width: BHAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateBhamsaResearch(s,d); return {segment:r.segment,degree:r.bhamsaDegree}; } },
  { name: "D40", count: 40, width: KHAVEDAMSA_SEGMENT_DEGREES, calculate: (s,d) => { const r=calculateKhavedamsaResearch(s,d); return {segment:r.segment,degree:r.khavedamsaDegree}; } },
];

for (const mapping of cases) {
  test(`${mapping.name} generated boundaries are half-open and degree-normalized`, () => {
    for (let boundary = 1; boundary < mapping.count; boundary += 1) {
      const exactDegree = boundary * mapping.width;
      const before = mapping.calculate(7, exactDegree - 1e-11);
      const exact = mapping.calculate(7, exactDegree);
      assert.equal(before.segment, boundary, `${mapping.name} immediately before boundary ${boundary}`);
      assert.equal(exact.segment, boundary + 1, `${mapping.name} exactly at boundary ${boundary}`);
      assert.ok(before.degree > 0 && before.degree < 30, `${mapping.name} prior segment degree at ${boundary}`);
      assert.ok(Math.abs(exact.degree) < 1e-9, `${mapping.name} boundary degree at ${boundary}: ${exact.degree}`);
    }
  });
}
