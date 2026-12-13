import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateAshtakavargaResearch } from "./ashtakavarga.research";

const signs = { sun:0, moon:1, mars:2, mercury:3, jupiter:4, venus:5, saturn:6, lagna:7 } as const;

test("calculates seven BAV tables and 337-point SAV with classical checksum totals", () => {
  const result = calculateAshtakavargaResearch({ signs });
  assert.equal(result.releaseStatus, "research_only");
  assert.deepEqual(result.planetTotals, {
    sun:48, moon:49, mars:39, mercury:54, jupiter:56, venus:52, saturn:39,
  });
  assert.equal(result.sarvaTotal, 337);
  assert.equal(result.bhinnashtakavarga.sun.length, 12);
  assert.equal(result.sarvashtakavarga.length, 12);
  assert.equal(result.houseScoresFromLagna.length, 12);
  assert.deepEqual(result.houseScoresFromLagna, Array.from({length:12}, (_, house) => result.sarvashtakavarga[(7 + house) % 12]));
});

test("rotating every natal sign rotates all BAV and SAV sign scores", () => {
  const base = calculateAshtakavargaResearch({ signs });
  const rotatedSigns = Object.fromEntries(Object.entries(signs).map(([key, sign]) => [key, (sign + 4) % 12])) as typeof signs;
  const rotated = calculateAshtakavargaResearch({ signs: rotatedSigns });
  for (const planet of Object.keys(base.bhinnashtakavarga) as Array<keyof typeof base.bhinnashtakavarga>) {
    for (let sign = 0; sign < 12; sign++) {
      assert.equal(rotated.bhinnashtakavarga[planet][(sign + 4) % 12], base.bhinnashtakavarga[planet][sign]);
    }
  }
  for (let sign = 0; sign < 12; sign++) {
    assert.equal(rotated.sarvashtakavarga[(sign + 4) % 12], base.sarvashtakavarga[sign]);
  }
});

test("rejects missing or invalid contributor placements", () => {
  assert.throws(() => calculateAshtakavargaResearch(null as never), /Eight contributor/);
  assert.throws(() => calculateAshtakavargaResearch({ signs: { ...signs, moon: 12 } }), /moon sign/);
  assert.throws(() => calculateAshtakavargaResearch({ signs: { ...signs, lagna: -1 } }), /lagna sign/);
  assert.throws(() => calculateAshtakavargaResearch({ signs: { ...signs, sun: 1.5 } }), /sun sign/);
});

test("provides each planet BAV in Lagna-relative house order", () => {
  const result = calculateAshtakavargaResearch({ signs });
  for (const planet of Object.keys(result.bhinnashtakavarga) as Array<keyof typeof result.bhinnashtakavarga>) {
    assert.deepEqual(
      result.bhinnashtakavargaByHouseFromLagna[planet],
      Array.from({ length: 12 }, (_, house) => result.bhinnashtakavarga[planet][(signs.lagna + house) % 12]),
    );
  }
});
