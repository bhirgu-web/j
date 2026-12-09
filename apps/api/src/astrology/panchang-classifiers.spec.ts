import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLinearizedLahiriAyanamsha, classifySiderealCoordinate } from "./kundli-calculation";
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
  assert.throws(() => classifyKarana(Number.NaN), /finite number/);
  assert.throws(() => classifyNityaYoga(10, Number.POSITIVE_INFINITY, instant), /finite number/);
  assert.throws(() => classifyNityaYoga(10, 20, new Date(Number.NaN)), /valid instant/);
});


test("matches independent Swiss Ephemeris Moshier Panchang reference classifications", () => {
  // Reference: Swiss Ephemeris 2.10.03, calc_ut, default Moshier fallback,
  // geocentric apparent ecliptic positions for 2024-04-08 00:36:00 UTC.
  // Sun 18.6733987372°, Moon 8.2802902277° tropical; Swiss Lahiri
  // ayanamsha 24.1960933611°. This is a broad classifier fixture, not a
  // claim that the sunrise/ephemeris pipeline is validated to this precision.
  const referenceSun = 18.67339873724004;
  const referenceMoon = 8.280290227653337;
  const referenceAyanamsha = 24.196093361083513;
  const referenceSiderealMoon = (referenceMoon - referenceAyanamsha + 360) % 360;
  const referenceElongation = (referenceMoon - referenceSun + 360) % 360;

  const nakshatra = classifySiderealCoordinate(referenceSiderealMoon);
  assert.equal(nakshatra.nakshatraIndex, 26);
  assert.equal(nakshatra.nakshatra, "Uttara Bhadrapada");
  assert.equal(nakshatra.pada, 4);
  assert.equal(classifyKarana(referenceElongation).name, "Chatushpada");
  assert.equal(
    classifyNityaYoga(referenceSun, referenceMoon, instant).name,
    "Vaidhriti",
  );
});
