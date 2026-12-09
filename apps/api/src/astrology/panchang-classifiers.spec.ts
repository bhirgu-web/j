import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";
import { classifyKarana, classifyNityaYoga } from "./panchang-classifiers";

const instant = new Date("2024-04-08T00:36:00.000Z");
const ayanamsha = calculateLinearizedLahiriAyanamsha(instant);

function yogaAtSiderealSum(sum: number) {
  return classifyNityaYoga(ayanamsha, ayanamsha + sum, instant);
}

test("classifies all fixed karana positions and the movable cycle", () => {
  assert.equal(classifyKarana(0).name, "Kimstughna");
  assert.equal(classifyKarana(6).name, "Bava");
  assert.equal(classifyKarana(12).name, "Balava");
  assert.equal(classifyKarana(18).name, "Kaulava");
  assert.equal(classifyKarana(24).name, "Taitila");
  assert.equal(classifyKarana(30).name, "Garaja");
  assert.equal(classifyKarana(36).name, "Vanija");
  assert.equal(classifyKarana(42).name, "Vishti");
  assert.equal(classifyKarana(48).name, "Bava");
  assert.equal(classifyKarana(336).name, "Vishti");
  assert.equal(classifyKarana(342).name, "Shakuni");
  assert.equal(classifyKarana(348).name, "Chatushpada");
  assert.equal(classifyKarana(354).name, "Naga");
  assert.equal(classifyKarana(360).name, "Kimstughna");
  assert.equal(classifyKarana(6).tithiHalf, "second");
  assert.equal(classifyKarana(0).tithiHalf, "first");
});

test("classifies Nitya Yoga across exact 13-degree-20-minute boundaries", () => {
  assert.equal(yogaAtSiderealSum(0).name, "Vishkambha");
  assert.equal(yogaAtSiderealSum(13 + 20 / 60 - 1e-8).name, "Vishkambha");
  assert.equal(yogaAtSiderealSum(13 + 20 / 60).name, "Priti");
  assert.equal(yogaAtSiderealSum(26 + 40 / 60).name, "Ayushman");
  assert.equal(yogaAtSiderealSum(359.999999).name, "Vaidhriti");
  assert.equal(yogaAtSiderealSum(360).name, "Vishkambha");
});

test("rejects invalid classifier inputs", () => {
  assert.throws(() => classifyKarana(Number.NaN), /finite numbers/);
  assert.throws(() => classifyNityaYoga(10, Number.POSITIVE_INFINITY, instant), /finite numbers/);
  assert.throws(() => classifyNityaYoga(10, 20, new Date(Number.NaN)), /valid instant/);
});
