import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLinearizedLahiriAyanamsha, classifySiderealCoordinate } from "./kundli-calculation";
import { classifyKarana, classifyNityaYoga, classifyNakshatraPada } from "./panchang-classifiers";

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

test("covers every half-tithi boundary with half-open 6-degree segments", () => {
  const names = [
    "Kimstughna",
    ...Array.from({ length: 8 }, () => ["Bava", "Balava", "Kaulava", "Taitila", "Garaja", "Vanija", "Vishti"]).flat(),
    "Shakuni", "Chatushpada", "Naga",
  ] as const;
  for (let ordinal = 1; ordinal <= 60; ordinal++) {
    const boundary = (ordinal - 1) * 6;
    const midpoint = boundary + 3;
    assert.equal(classifyKarana(midpoint).ordinal, ordinal, `midpoint for ordinal ${ordinal}`);
    assert.equal(classifyKarana(midpoint).name, names[ordinal - 1], `name for ordinal ${ordinal}`);
    assert.equal(classifyKarana(boundary).ordinal, ordinal, `boundary for ordinal ${ordinal}`);
    assert.equal(classifyKarana(boundary).name, names[ordinal - 1], `boundary name for ordinal ${ordinal}`);
    const justBefore = (boundary - 1e-7 + 360) % 360;
    assert.equal(
      classifyKarana(justBefore).ordinal,
      ordinal === 1 ? 60 : ordinal - 1,
      `just before ordinal ${ordinal}`,
    );
  }
  assert.equal(classifyKarana(360).ordinal, 1);
});

test("classifies Nitya Yoga across exact 13-degree-20-minute boundaries", () => {
  assert.equal(yogaAtSiderealSum(0).name, "Vishkambha");
  assert.equal(yogaAtSiderealSum(13 + 20 / 60 - 1e-8).name, "Vishkambha");
  assert.equal(yogaAtSiderealSum(13 + 20 / 60).name, "Priti");
  assert.equal(yogaAtSiderealSum(26 + 40 / 60).name, "Ayushman");
  assert.equal(yogaAtSiderealSum(359.999999).name, "Vaidhriti");
  assert.equal(yogaAtSiderealSum(360).name, "Vishkambha");
});

test("covers all 27 Nitya Yoga segments and their exact boundaries", () => {
  const names = [
    "Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda",
    "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva", "Vyaghata",
    "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyana", "Parigha", "Shiva",
    "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti",
  ] as const;
  const segment = 360 / 27;
  for (let ordinal = 1; ordinal <= 27; ordinal++) {
    const boundary = (ordinal - 1) * segment;
    const midpoint = boundary + segment / 2;
    assert.equal(yogaAtSiderealSum(midpoint).ordinal, ordinal, `midpoint for yoga ${ordinal}`);
    assert.equal(yogaAtSiderealSum(midpoint).name, names[ordinal - 1], `name for yoga ${ordinal}`);
    assert.equal(yogaAtSiderealSum(boundary).ordinal, ordinal, `boundary for yoga ${ordinal}`);
    assert.equal(yogaAtSiderealSum(boundary).name, names[ordinal - 1], `boundary name for yoga ${ordinal}`);
    const justBefore = (boundary - 1e-7 + 360) % 360;
    assert.equal(
      yogaAtSiderealSum(justBefore).ordinal,
      ordinal === 1 ? 27 : ordinal - 1,
      `just before yoga ${ordinal}`,
    );
  }
  assert.equal(yogaAtSiderealSum(360).ordinal, 1);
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
    "Indra",
  );
});


test("matches multiple independent Swiss Ephemeris Moshier/Lahiri Panchang fixtures", () => {
  // Reference positions from Swiss Ephemeris 2.10.03 calc_ut with
  // FLG_MOSEPH | FLG_SPEED (260), geocentric apparent tropical positions;
  // sidereal Moon/yoga use get_ayanamsa_ut with SIDM_LAHIRI.
  // The production candidate uses its own preliminary linear Lahiri model,
  // so this intentionally checks broad discrete classifications only.
  const fixtures = [
    {
      utc: "1990-05-20T09:05:00.000Z",
      sun: 59.09607066972078,
      moon: 1.516777143380308,
      nakshatra: "Uttara Bhadrapada",
      pada: 2,
      karana: "Bava",
      yoga: "Vishkambha",
    },
    {
      utc: "2000-01-01T12:00:00.000Z",
      sun: 280.36891967534336,
      moon: 223.32377543840954,
      nakshatra: "Swati",
      pada: 4,
      karana: "Bava",
      yoga: "Dhriti",
    },
    {
      utc: "2019-01-01T12:00:00.000Z",
      sun: 280.7663312043794,
      moon: 228.83902024079333,
      nakshatra: "Vishakha",
      pada: 2,
      karana: "Balava",
      yoga: "Dhriti",
    },
    {
      utc: "2025-01-15T06:30:00.000Z",
      sun: 295.35568777621177,
      moon: 131.7067939458883,
      nakshatra: "Ashlesha",
      pada: 1,
      karana: "Taitila",
      yoga: "Priti",
    },
    {
      utc: "2026-06-21T12:00:00.000Z",
      sun: 90.14281965764918,
      moon: 175.21723539972737,
      nakshatra: "Uttara Phalguni",
      pada: 2,
      karana: "Vishti",
      yoga: "Vyatipata",
    },
  ] as const;

  for (const fixture of fixtures) {
    const at = new Date(fixture.utc);
    const ayan = calculateLinearizedLahiriAyanamsha(at);
    const siderealMoon = (fixture.moon - ayan + 360) % 360;
    const nakshatra = classifySiderealCoordinate(siderealMoon);
    const elongation = (fixture.moon - fixture.sun + 360) % 360;

    assert.equal(nakshatra.nakshatra, fixture.nakshatra, fixture.utc);
    assert.equal(nakshatra.pada, fixture.pada, fixture.utc);
    assert.equal(classifyKarana(elongation).name, fixture.karana, fixture.utc);
    assert.equal(
      classifyNityaYoga(fixture.sun, fixture.moon, at).name,
      fixture.yoga,
      fixture.utc,
    );
  }
});

test("classifies nakshatra and pada using sidereal Moon longitude", () => {
  const fixtures = [
    { moon: 8.280290227653337, utc: "2024-04-08T00:36:00.000Z", name: "Uttara Bhadrapada", pada: 4, lord: "Saturn" },
    { moon: 1.516777143380308, utc: "1990-05-20T09:05:00.000Z", name: "Uttara Bhadrapada", pada: 2, lord: "Saturn" },
    { moon: 223.32377543840954, utc: "2000-01-01T12:00:00.000Z", name: "Swati", pada: 4, lord: "Rahu" },
    { moon: 228.83902024079333, utc: "2019-01-01T12:00:00.000Z", name: "Vishakha", pada: 2, lord: "Jupiter" },
    { moon: 131.7067939458883, utc: "2025-01-15T06:30:00.000Z", name: "Ashlesha", pada: 1, lord: "Mercury" },
  ] as const;
  for (const fixture of fixtures) {
    const result = classifyNakshatraPada(fixture.moon, new Date(fixture.utc));
    assert.equal(result.name, fixture.name, fixture.utc);
    assert.equal(result.pada, fixture.pada, fixture.utc);
    assert.equal(result.lord, fixture.lord, fixture.utc);
    assert.ok(result.ordinal >= 1 && result.ordinal <= 27);
  }
});

test("rejects invalid nakshatra classifier inputs", () => {
  assert.throws(() => classifyNakshatraPada(Number.NaN, instant), /finite number/);
  assert.throws(() => classifyNakshatraPada(10, new Date(Number.NaN)), /valid instant/);
});
