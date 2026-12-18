import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import {
  calculateKundliResearchPreview,
  calculateWholeSignHouse,
  calculateLinearizedLahiriAyanamsha,
  classifySiderealCoordinate,
  calculateTropicalAscendant,
  classifyTithi,
} from "./kundli-calculation";
import { calculateVimshottariMahadashaPreview } from "./vimshottari-dasha";
import { calculateChaturthamsaResearch } from "./varga-chaturthamsa.research";
import { calculateSaptamsaResearch } from "./varga-saptamsa.research";
import { calculateDasamsaResearch } from "./varga-dasamsa.research";
import { calculateDwadasamsaResearch } from "./varga-dwadasamsa.research";
import { calculateVimsamsaResearch } from "./varga-vimsamsa.research";
import { calculateChaturvimsamsaResearch } from "./varga-chaturvimsamsa.research";
import { calculateBhamsaResearch } from "./varga-bhamsa.research";
import { calculateTrimsamsaResearch } from "./varga-trimsamsa.research";
import { calculateKhavedamsaResearch } from "./varga-khavedamsa.research";
import { calculateAkshavedamsaResearch } from "./varga-akshavedamsa.research";
import { calculateShashtiamsaResearch } from "./varga-shashtiamsa.research";
import { buildShadbalaReadinessResearch } from "./shadbala-readiness.research";

const instant = "1990-05-20T09:05:00.000Z";

function dms(degrees: number, minutes: number, seconds: number): number {
  return degrees + minutes / 60 + seconds / 3600;
}

function angularErrorArcseconds(actualDegrees: number, expectedDegrees: number): number {
  return Math.abs(actualDegrees - expectedDegrees) * 3600;
}

test("mean Lahiri reference agrees with published J2000 anchor within 0.1 arcsecond", () => {
  // Swiss Ephemeris documentation: 1 Jan 2000, 12:00 TT, mean Lahiri = 23°51'25.5324".
  const value = calculateLinearizedLahiriAyanamsha(new Date("2000-01-01T12:00:00.000Z"));
  assert.ok(angularErrorArcseconds(value, dms(23, 51, 25.5324)) < 0.1);
});

test("mean Lahiri linear model tracks published 2019 and 2020 IAE comparison values", () => {
  // Swiss Ephemeris Appendix E reproduces IAE 2019 mean ayanamsha values at 12:00 TT.
  const references = [
    { utc: "2019-01-01T12:00:00.000Z", expected: dms(24, 7, 21.1353) },
    { utc: "2020-01-01T12:00:00.000Z", expected: dms(24, 8, 11.3962) },
  ];
  for (const reference of references) {
    const actual = calculateLinearizedLahiriAyanamsha(new Date(reference.utc));
    assert.ok(
      angularErrorArcseconds(actual, reference.expected) < 0.15,
      `mean Lahiri reference mismatch for ${reference.utc}: ${angularErrorArcseconds(actual, reference.expected)} arcseconds`,
    );
  }
});


test("sidereal coordinate includes exact DMS display, sign lord and Nakshatra lord", () => {
  const ashvini = classifySiderealCoordinate(dms(0, 0, 0));
  assert.equal(ashvini.signLord, "Mars");
  assert.equal(ashvini.nakshatra, "Ashwini");
  assert.equal(ashvini.nakshatraLord, "Ketu");
  assert.deepEqual(ashvini.degreesMinutesSeconds, { degrees: 0, minutes: 0, seconds: 0 });

  const bharani = classifySiderealCoordinate(dms(13, 20, 0));
  assert.equal(bharani.nakshatra, "Bharani");
  assert.equal(bharani.nakshatraLord, "Venus");
  assert.deepEqual(bharani.degreesMinutesSeconds, { degrees: 13, minutes: 20, seconds: 0 });

  const rohini = classifySiderealCoordinate(dms(40, 0, 0));
  assert.equal(rohini.signLord, "Venus");
  assert.equal(rohini.nakshatra, "Rohini");
  assert.equal(rohini.nakshatraLord, "Moon");
});

test("keeps rounded DMS display inside the classified Rashi at every sign boundary", () => {
  const signCodes = [
    "mesha", "vrishabha", "mithuna", "karka", "simha", "kanya",
    "tula", "vrishchika", "dhanu", "makara", "kumbha", "meena",
  ];
  for (let signIndex = 0; signIndex < 12; signIndex++) {
    const justBeforeBoundary = classifySiderealCoordinate((signIndex + 1) * 30 - 1e-7);
    assert.equal(justBeforeBoundary.sign.code, signCodes[signIndex]);
    assert.ok(justBeforeBoundary.degreesMinutesSeconds.degrees <= 29);
    assert.ok(justBeforeBoundary.degreesMinutesSeconds.minutes < 60);
    assert.ok(justBeforeBoundary.degreesMinutesSeconds.seconds < 60);

    const atBoundary = classifySiderealCoordinate((signIndex + 1) * 30);
    assert.equal(atBoundary.degreesMinutesSeconds.degrees, 0);
    assert.equal(atBoundary.degreesMinutesSeconds.minutes, 0);
    assert.equal(atBoundary.degreesMinutesSeconds.seconds, 0);
  }
});

test("classifies all 108 exact Pada boundaries and epsilon probes consistently", () => {
  const segment = 360 / 108;
  const epsilon = 1e-8;

  for (let boundaryIndex = 0; boundaryIndex < 108; boundaryIndex++) {
    const boundary = boundaryIndex * segment;
    const previousIndex = (boundaryIndex + 107) % 108;
    const expectedAtBoundaryNakshatra = Math.floor(boundaryIndex / 4) + 1;
    const expectedAtBoundaryPada = (boundaryIndex % 4) + 1;

    const before = classifySiderealCoordinate(boundary - epsilon);
    const exact = classifySiderealCoordinate(boundary);
    const after = classifySiderealCoordinate(boundary + epsilon);

    assert.equal(before.nakshatraIndex, Math.floor(previousIndex / 4) + 1, `Nakshatra immediately before boundary ${boundaryIndex}`);
    assert.equal(before.pada, (previousIndex % 4) + 1, `Pada immediately before boundary ${boundaryIndex}`);
    assert.equal(exact.nakshatraIndex, expectedAtBoundaryNakshatra, `Nakshatra at boundary ${boundaryIndex}`);
    assert.equal(exact.pada, expectedAtBoundaryPada, `Pada at boundary ${boundaryIndex}`);
    assert.equal(after.nakshatraIndex, expectedAtBoundaryNakshatra, `Nakshatra immediately after boundary ${boundaryIndex}`);
    assert.equal(after.pada, expectedAtBoundaryPada, `Pada immediately after boundary ${boundaryIndex}`);
  }
});

test("whole-sign Bhava calculation covers all 144 sign pairs and validates indices", () => {
  for (let ascendantSign = 0; ascendantSign < 12; ascendantSign++) {
    for (let planetSign = 0; planetSign < 12; planetSign++) {
      const expected = ((planetSign - ascendantSign + 12) % 12) + 1;
      assert.equal(calculateWholeSignHouse(planetSign, ascendantSign), expected);
    }
    assert.equal(calculateWholeSignHouse(ascendantSign, ascendantSign), 1);
    assert.equal(calculateWholeSignHouse((ascendantSign + 11) % 12, ascendantSign), 12);
    assert.equal(calculateWholeSignHouse((ascendantSign + 1) % 12, ascendantSign), 2);
  }

  for (const invalid of [-1, 12, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => calculateWholeSignHouse(invalid, 0), /Planet sign index/);
    assert.throws(() => calculateWholeSignHouse(0, invalid), /Ascendant sign index/);
  }
});

test("tropical ascendant is finite and normalized for Jaipur", () => {
  const value = calculateTropicalAscendant(new Date(instant), 26.9124, 75.7873);
  assert.ok(Number.isFinite(value));
  assert.ok(value >= 0 && value < 360);
});

test("research preview returns all nine grahas, Lagna, nakshatra/pada and tithi", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.planets.length, 9);
  assert.equal(result.ashtakavarga.releaseStatus, "research_only");
  assert.equal(result.grahaDrishti.releaseStatus, "research_only");
  assert.equal(result.grahaConjunctions.releaseStatus, "research_only");
  assert.equal(result.bhavaLordship.releaseStatus, "research_only");
  assert.equal(result.bhavaLordship.houses.length, 12);
  assert.equal(result.bhavaLordship.houses[0].house, 1);
  assert.equal(result.vimshottariAtBirth.releaseStatus, "research_only");
  assert.ok(result.vimshottariBirthTimeline.antardashaPeriods.length > 0);
  assert.ok(result.vimshottariBirthTimeline.pratyantardashaPeriods.length > 0);
  assert.ok(result.vimshottariBirthTimeline.sookshmaPeriods.length > 0);
  assert.ok(result.vimshottariBirthTimeline.pranaPeriods.length >= result.vimshottariBirthTimeline.sookshmaPeriods.length);
  assert.equal(result.vimshottariBirthTimeline.antardashaPeriods.at(-1)?.endUtc, result.vimshottariBirthTimeline.startingMahadasha.theoreticalEndUtc);
  assert.equal(result.vimshottariBirthTimeline.sookshmaPeriods.at(-1)?.endUtc, result.vimshottariBirthTimeline.startingMahadasha.theoreticalEndUtc);
  assert.equal(result.vimshottariBirthTimeline.pranaPeriods.at(-1)?.endUtc, result.vimshottariBirthTimeline.startingMahadasha.theoreticalEndUtc);
  assert.equal(result.vimshottariAtBirth.atUtc, instant);
  assert.ok(result.vimshottariAtBirth.active.mahadasha.periodStartUtc <= instant);
  assert.ok(result.vimshottariAtBirth.active.prana.periodEndUtc > instant);
  assert.ok(result.grahaConjunctions.conjunctions.every((group) => group.grahas.length >= 2));
  assert.ok(result.grahaConjunctions.conjunctions.every((group) => group.wholeSignHouse !== null));
  assert.ok(result.grahaDrishti.aspects.every((aspect) => aspect.targetHouseFromLagna >= 1 && aspect.targetHouseFromLagna <= 12));
  assert.equal(result.chartLayouts.northIndian.style, "north_indian");
  assert.equal(result.chartLayouts.northIndian.cells.length, 12);
  assert.equal(result.chartLayouts.southIndian.style, "south_indian");
  assert.equal(result.chartLayouts.southIndian.cells.length, 16);
  assert.equal(result.chartLayouts.northIndian.cells.flatMap((cell) => cell.placements).length, 10);
  assert.equal(result.chartLayouts.southIndian.cells.flatMap((cell) => cell.placements).length, 10);
  assert.equal(result.ashtakavarga.sarvaTotal, 337);
  assert.deepEqual(result.ashtakavarga.planetTotals, { sun:48, moon:49, mars:39, mercury:54, jupiter:56, venus:52, saturn:39 });
  assert.equal(result.ascendant.wholeSignHouse, 1);
  assert.equal(result.ascendant.navamsa.releaseStatus, "research_only");
  assert.equal(result.ascendant.hora.releaseStatus, "research_only");
  assert.equal(result.ascendant.drekkana.releaseStatus, "research_only");
  assert.ok([4, 5].includes(result.ascendant.hora.horaSign));
  assert.ok(result.ascendant.navamsa.navamsaSign >= 1 && result.ascendant.navamsa.navamsaSign <= 12);
  assert.ok(result.planets.every((planet) => planet.longitudeDegrees >= 0 && planet.longitudeDegrees < 360));
  assert.ok(result.planets.every((planet) => planet.pada >= 1 && planet.pada <= 4));
  assert.ok(result.planets.every((planet) => planet.signLord.length > 0 && planet.nakshatraLord.length > 0));
  assert.ok(result.planets.filter((planet) => planet.body !== "rahu" && planet.body !== "ketu").every((planet) => planet.dignity?.releaseStatus === "research_only"));
  assert.ok(result.planets.filter((planet) => planet.body === "rahu" || planet.body === "ketu").every((planet) => planet.dignity === undefined));
  assert.ok(result.planets.every((planet) => planet.degreesMinutesSeconds.seconds >= 0 && planet.degreesMinutesSeconds.seconds < 60));
  assert.ok(result.planets.every((planet) => planet.wholeSignHouse >= 1 && planet.wholeSignHouse <= 12));
  assert.ok(result.planets.every((planet) => planet.navamsa.releaseStatus === "research_only"));
  assert.ok(result.planets.every((planet) => planet.hora.releaseStatus === "research_only"));
  assert.ok(result.planets.every((planet) => planet.drekkana.releaseStatus === "research_only"));
  assert.ok(result.planets.every((planet) => planet.drekkana.drekkanaSign >= 1 && planet.drekkana.drekkanaSign <= 12));
  assert.ok(result.planets.every((planet) => [4, 5].includes(planet.hora.horaSign)));
  assert.ok(result.planets.every((planet) => planet.navamsa.navamsaSign >= 1 && planet.navamsa.navamsaSign <= 12));
  assert.ok(result.planets.every((planet) => planet.navamsa.navamsaDegree >= 0 && planet.navamsa.navamsaDegree < 30));
  assert.ok(result.tithi.number >= 1 && result.tithi.number <= 15);
  assert.ok(["Shukla", "Krishna"].includes(result.tithi.paksha));
  assert.equal(result.settings.ayanamsha, "lahiri-linearized-mean-j2000-tt-v2");
  assert.ok(result.limitations.length >= 5);
});

test("integrates D9 for Lagna and all nine grahas using their sidereal Rashi coordinates", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  const coordinates = [result.ascendant, ...result.planets];
  for (const coordinate of coordinates) {
    assert.equal(coordinate.navamsa.rashiSign, Math.floor(coordinate.longitudeDegrees / 30) + 1);
    assert.equal(coordinate.navamsa.rashiDegree, coordinate.degreesInSign);
    assert.equal(coordinate.navamsa.releaseStatus, "research_only");
    assert.equal(coordinate.navamsa.algorithm, "parashari-navamsa-nine-equal-segments-v1");
  }
});

test("integrates D2 Hora mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    assert.equal(coordinate.hora.rashiSign, Math.floor(coordinate.longitudeDegrees / 30) + 1);
    assert.equal(coordinate.hora.rashiDegree, coordinate.degreesInSign);
    assert.equal(coordinate.hora.releaseStatus, "research_only");
    assert.equal(coordinate.hora.algorithm, "parashari-d2-odd-sun-even-moon-half-sign-v1");
  }
});

test("exposes only per-graha research Naisargika Bala and never fabricates a six-part Shadbala total", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  const classical = result.planets.filter((planet) => planet.body !== "rahu" && planet.body !== "ketu");
  assert.equal(classical.length, 7);
  for (const planet of classical) {
    assert.equal(planet.naisargikaBala?.releaseStatus, "research_only");
    assert.equal(planet.naisargikaBala?.component, "naisargika");
    assert.ok(Number.isFinite(planet.naisargikaBala?.virupas));
    assert.equal("shadbala" in planet, false);
    assert.equal("shadbalaTotalVirupas" in planet, false);
  }
  for (const node of result.planets.filter((planet) => planet.body === "rahu" || planet.body === "ketu")) {
    assert.equal(node.naisargikaBala, undefined);
  }
});

test("reports six blocked Shadbala components without emitting a fabricated total", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  const classical = result.planets.filter((planet) => planet.body !== "rahu" && planet.body !== "ketu");
  assert.equal(classical.length, 7);
  for (const planet of classical) {
    const readiness = planet.shadbalaReadiness;
    assert.equal(readiness?.releaseStatus, "research_only");
    assert.equal(readiness?.status, "not_calculated");
    assert.equal(readiness?.isComplete, false);
    assert.deepEqual(readiness?.missingComponents, ["sthana", "dig", "kala", "cheshta", "naisargika", "drik"]);
    assert.equal(readiness?.totalVirupas, null);
    assert.equal(readiness?.totalRupas, null);
    assert.equal(Object.keys(readiness?.components ?? {}).length, 6);
    assert.ok(Object.values(readiness?.components ?? {}).every((item) => item.status === "blocked" && item.missingRequirements.length > 0));
  }
  assert.throws(() => buildShadbalaReadinessResearch("rahu" as any), /supported classical Shadbala planet/);
});

test("research preview rejects invalid timestamps and coordinates", () => {
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: "not-a-date", latitude: 0, longitude: 0 }), /ISO-8601/);
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: instant, latitude: 91, longitude: 0 }), /Latitude/);
  assert.throws(() => calculateKundliResearchPreview({ utcInstant: instant, latitude: 0, longitude: 181 }), /Longitude/);
});


test("ephemeris adapter declares a consistent geocentric true-ecliptic-of-date frame", () => {
  const bodies = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const;
  for (const body of bodies) {
    const result = calculateGeocentricTropicalLongitude(body, new Date(instant));
    assert.equal(result.body, body);
    assert.equal(result.frame, "geocentric_true_ecliptic_of_date");
    assert.equal(result.zodiac, "tropical");
    assert.equal(result.provider, "astronomy-engine");
    assert.equal(result.providerVersion, "2.1.19");
    assert.ok(Number.isFinite(result.longitudeDegrees));
    assert.ok(result.longitudeDegrees >= 0 && result.longitudeDegrees < 360);
    assert.ok(Number.isFinite(result.latitudeDegrees));
    // Astronomy Engine's lunar spherical routine does not expose the same
    // optional aberration switch as GeoVector/SunPosition.
    assert.equal(result.aberrationCorrected, body !== "moon");
  }
});


test("planetary positions stay within broad independent Moshier reference envelopes", () => {
  // Swiss Ephemeris 2.10.03 calc_ut, default apparent geocentric ecliptic
  // of date. Returned flag 4 confirms the built-in Moshier fallback was used.
  // These are coarse cross-engine sanity envelopes, not precision claims.
  const fixtures = [
    {
      utc: "1990-05-20T09:05:00.000Z",
      values: {
        sun: [59.096070670, 0.000140464],
        moon: [1.516777143, 3.945800265],
        mercury: [38.330633138, -3.259999410],
        venus: [18.401368539, -1.923761587],
        mars: [351.951929934, -1.779354850],
        jupiter: [100.479007833, 0.149443499],
        saturn: [295.148203680, 0.149432935],
      },
    },
    {
      utc: "2000-01-01T12:00:00.000Z",
      values: {
        sun: [280.368919675, 0.000232327],
        moon: [223.323775438, 5.170815469],
        mercury: [271.889275007, -0.994825182],
        venus: [241.565798326, 2.066347991],
        mars: [327.963313319, -1.067782948],
        jupiter: [25.253030309, -1.262172836],
        saturn: [40.395638956, -2.444822555],
      },
    },
    {
      utc: "2024-04-08T18:00:00.000Z",
      values: {
        sun: [19.386208077, -0.000055398],
        moon: [19.182674032, 0.329250450],
        mercury: [24.807093669, 2.836329529],
        venus: [4.427215751, -1.496521054],
        mars: [343.040171413, -1.244692705],
        jupiter: [49.042597435, -0.801663877],
        saturn: [344.453721129, -1.684410041],
      },
    },
  ] as const;
  const bodies = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const;
  const angularDifference = (actual: number, expected: number) =>
    Math.abs(((actual - expected + 540) % 360) - 180);

  for (const fixture of fixtures) {
    for (const body of bodies) {
      const [expectedLongitude, expectedLatitude] = fixture.values[body];
      const actual = calculateGeocentricTropicalLongitude(body, new Date(fixture.utc));
      const longitudeTolerance = body === "moon" ? 0.03 : 0.01;
      const latitudeTolerance = body === "moon" ? 0.03 : 0.01;
      assert.ok(
        angularDifference(actual.longitudeDegrees, expectedLongitude) <= longitudeTolerance,
        `${body} longitude mismatch at ${fixture.utc}: ${angularDifference(actual.longitudeDegrees, expectedLongitude)} degrees`,
      );
      assert.ok(
        Math.abs(actual.latitudeDegrees - expectedLatitude) <= latitudeTolerance,
        `${body} latitude mismatch at ${fixture.utc}: ${Math.abs(actual.latitudeDegrees - expectedLatitude)} degrees`,
      );
    }
  }
});


test("tropical ascendant agrees with independent Swiss Ephemeris house-angle fixtures", () => {
  // Swiss Ephemeris 2.10.03 houses_ex(..., hsys='P'), UT, east-positive longitude.
  // Compare only the Ascendant angle; house cusps are not used by this whole-sign prototype.
  // The 0.01-degree envelope is a broad cross-engine sanity bound, not a precision claim.
  const fixtures = [
    { utc: "1990-05-20T09:05:00.000Z", latitude: 26.9124, longitude: 75.7873, expected: 179.823035160 },
    { utc: "2000-01-01T12:00:00.000Z", latitude: 0, longitude: 0, expected: 11.373899605 },
    { utc: "2024-04-08T18:00:00.000Z", latitude: -33.8688, longitude: 151.2093, expected: 350.460301820 },
    { utc: "1985-06-15T00:00:00.000Z", latitude: 60, longitude: 10, expected: 13.902302248 },
    { utc: "2010-09-23T03:30:00.000Z", latitude: -23.55, longitude: -46.6333, expected: 87.130951352 },
  ];
  const angularDifference = (actual: number, expected: number) =>
    Math.abs(((actual - expected + 540) % 360) - 180);

  for (const fixture of fixtures) {
    const actual = calculateTropicalAscendant(
      new Date(fixture.utc),
      fixture.latitude,
      fixture.longitude,
    );
    assert.ok(
      angularDifference(actual, fixture.expected) <= 0.01,
      `Ascendant mismatch at ${fixture.utc}, ${fixture.latitude}, ${fixture.longitude}: ${angularDifference(actual, fixture.expected)} degrees`,
    );
  }
});


test("all 12 Rashi boundaries advance into the next sign", () => {
  const signs = [
    "mesha", "vrishabha", "mithuna", "karka", "simha", "kanya",
    "tula", "vrishchika", "dhanu", "makara", "kumbha", "meena",
  ];
  for (let index = 0; index < 12; index++) {
    const boundary = index * 30;
    assert.equal(classifySiderealCoordinate(boundary).sign.code, signs[index]);
    assert.equal(classifySiderealCoordinate(boundary + 1e-8).sign.code, signs[index]);
    if (index > 0) {
      assert.equal(classifySiderealCoordinate(boundary - 1e-8).sign.code, signs[index - 1]);
    }
  }
  assert.equal(classifySiderealCoordinate(360).sign.code, "mesha");
  assert.equal(classifySiderealCoordinate(-1e-8).sign.code, "meena");
});

test("all 108 Nakshatra Pada segments have correct boundary classification", () => {
  const segment = 360 / 108;
  for (let index = 0; index < 108; index++) {
    const boundary = index * segment;
    const exact = classifySiderealCoordinate(boundary);
    assert.equal(exact.nakshatraIndex, Math.floor(index / 4) + 1, `Nakshatra at pada boundary ${index}`);
    assert.equal(exact.pada, (index % 4) + 1, `Pada at boundary ${index}`);

    if (index > 0) {
      const justBefore = classifySiderealCoordinate(boundary - 1e-8);
      assert.equal(justBefore.nakshatraIndex, Math.floor((index - 1) / 4) + 1);
      assert.equal(justBefore.pada, ((index - 1) % 4) + 1);
    }

    const justAfter = classifySiderealCoordinate(boundary + 1e-8);
    assert.equal(justAfter.nakshatraIndex, Math.floor(index / 4) + 1);
    assert.equal(justAfter.pada, (index % 4) + 1);
  }
  assert.equal(classifySiderealCoordinate(360).nakshatra, "Ashwini");
  assert.equal(classifySiderealCoordinate(360).pada, 1);
});

test("sidereal coordinate classifier rejects non-finite values", () => {
  assert.throws(() => classifySiderealCoordinate(Number.NaN), /finite/);
  assert.throws(() => classifySiderealCoordinate(Number.POSITIVE_INFINITY), /finite/);
});

test("mean Rahu and Ketu are exactly opposite and assigned consistent houses", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  const rahu = result.planets.find((planet) => planet.body === "rahu");
  const ketu = result.planets.find((planet) => planet.body === "ketu");
  assert.ok(rahu);
  assert.ok(ketu);
  const directedDifference = ((ketu.longitudeDegrees - rahu.longitudeDegrees) % 360 + 360) % 360;
  assert.ok(Math.abs(directedDifference - 180) < 1e-10);
  assert.equal(ketu.wholeSignHouse, ((rahu.wholeSignHouse - 1 + 6) % 12) + 1);
  assert.equal(rahu.motion, "node");
  assert.equal(ketu.motion, "node");
});



test("mean lunar node polynomial stays within a broad Swiss Ephemeris Moshier envelope", () => {
  // Independent reference: Swiss Ephemeris 2.10.03 calc_ut(SE_MEAN_NODE, SEFLG_MOSEPH).
  // calc_ut accepts UT and performs its own Delta-T conversion; the local model evaluates TT.
  // The polynomial is a compact classical mean-node model, not Swiss Ephemeris's ELP/Moshier model.
  // A 20-arcsecond envelope is a coarse cross-model check, not a precision claim.
  const fixtures = [
    { utc: "1985-06-15T00:00:00.000Z", expected: 46.410871875630 },
    { utc: "1990-05-20T09:05:00.000Z", expected: 311.080776003717 },
    { utc: "2000-01-01T12:00:00.000Z", expected: 125.040646056616 },
    { utc: "2019-01-01T12:00:00.000Z", expected: 117.541260917264 },
    { utc: "2024-04-08T18:00:00.000Z", expected: 15.647729883628 },
  ];
  const angularDifference = (actual: number, expected: number) =>
    Math.abs(((actual - expected + 540) % 360) - 180);

  for (const fixture of fixtures) {
    const preview = calculateKundliResearchPreview({
      utcInstant: fixture.utc,
      latitude: 0,
      longitude: 0,
    });
    const rahu = preview.planets.find((planet) => planet.body === "rahu");
    const ketu = preview.planets.find((planet) => planet.body === "ketu");
    assert.ok(rahu);
    assert.ok(ketu);
    // Convert the sidereal preview back to the model's tropical mean-node longitude.
    const tropicalNode = (rahu.longitudeDegrees + preview.ayanamshaDegrees) % 360;
    const errorArcseconds = angularDifference(tropicalNode, fixture.expected) * 3600;
    assert.ok(
      errorArcseconds <= 20,
      `mean-node mismatch at ${fixture.utc}: ${errorArcseconds} arcseconds`,
    );
    const ketuTropical = (ketu.longitudeDegrees + preview.ayanamshaDegrees) % 360;
    assert.ok(
      angularDifference(ketuTropical, (fixture.expected + 180) % 360) * 3600 <= 20,
      `Ketu opposite-node mismatch at ${fixture.utc}`,
    );
    assert.equal(
      ketu.wholeSignHouse,
      ((rahu.wholeSignHouse - 1 + 6) % 12) + 1,
      `Ketu Bhava mismatch at ${fixture.utc}`,
    );
  }
});



test("all 30 tithi boundaries classify exact, just-before and just-after elongations", () => {
  const names = [
    "Pratipada", "Dvitiya", "Tritiya", "Chaturthi", "Panchami",
    "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
    "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
  ];
  for (let index = 0; index < 30; index++) {
    const boundary = index * 12;
    const exact = classifyTithi(boundary);
    assert.equal(exact.paksha, index < 15 ? "Shukla" : "Krishna");
    assert.equal(exact.number, (index % 15) + 1);
    assert.equal(exact.name, index === 14 ? "Purnima" : index === 29 ? "Amavasya" : names[index % 15]);

    const after = classifyTithi(boundary + 1e-8);
    assert.equal(after.paksha, index < 15 ? "Shukla" : "Krishna");
    assert.equal(after.number, (index % 15) + 1);

    if (index > 0) {
      const before = classifyTithi(boundary - 1e-8);
      assert.equal(before.paksha, (index - 1) < 15 ? "Shukla" : "Krishna");
      assert.equal(before.number, ((index - 1) % 15) + 1);
    }
  }
  assert.equal(classifyTithi(360).name, "Pratipada");
  assert.equal(classifyTithi(-1e-8).name, "Amavasya");
  assert.throws(() => classifyTithi(Number.NaN), /finite/);
});

test("tithi and paksha match independent Swiss Moshier Sun-Moon elongation fixtures", () => {
  // Swiss Ephemeris 2.10.03 calc_ut(SE_SUN/SE_MOON, SEFLG_MOSEPH), apparent
  // geocentric tropical longitudes recorded in the planetary fixture table above.
  // Expected tithi is independently derived from the wrapped Moon minus Sun longitude.
  const fixtures = [
    { sun: 59.096070670, moon: 1.516777143, paksha: "Krishna", number: 11, name: "Ekadashi" },
    { sun: 280.368919675, moon: 223.323775438, paksha: "Krishna", number: 11, name: "Ekadashi" },
    { sun: 19.386208077, moon: 19.182674032, paksha: "Krishna", number: 15, name: "Amavasya" },
  ] as const;
  for (const fixture of fixtures) {
    const elongation = ((fixture.moon - fixture.sun) % 360 + 360) % 360;
    const result = classifyTithi(elongation);
    assert.equal(result.paksha, fixture.paksha);
    assert.equal(result.number, fixture.number);
    assert.equal(result.name, fixture.name);
  }
});

// Boundary fixtures intentionally include exact values and +/- epsilon probes.

test("integrated Jaipur Kundli preview agrees with independent component reference fixtures", () => {
  // Independent inputs: Swiss Ephemeris 2.10.03 Moshier apparent geocentric
  // planetary longitudes and houses_ex Ascendant fixture above; mean Lahiri
  // J2000 anchor/linear rate and Swiss Moshier mean-node fixture above.
  // Expected sidereal positions are those references transformed by the
  // declared Lahiri model. These are broad integration envelopes, not
  // a claim that the research prototype is a production-grade Panchang.
  const result = calculateKundliResearchPreview({
    utcInstant: "1990-05-20T09:05:00.000Z",
    latitude: 26.9124,
    longitude: 75.7873,
  });
  const expectedLongitudes: Record<string, number> = {
    sun: 35.3733,
    moon: 337.7941,
    mercury: 14.6079,
    venus: 354.6786,
    mars: 328.2292,
    jupiter: 76.7563,
    saturn: 271.4255,
    rahu: 287.3581,
    ketu: 107.3581,
  };
  assert.ok(Math.abs(result.ascendant.longitudeDegrees - 156.1003) <= 0.02);
  for (const [body, expected] of Object.entries(expectedLongitudes)) {
    const planet = result.planets.find((item) => item.body === body);
    assert.ok(planet, `missing ${body} in integrated preview`);
    const error = Math.abs(((planet.longitudeDegrees - expected + 540) % 360) - 180);
    assert.ok(error <= 0.02, `${body} sidereal longitude error: ${error} degrees`);
  }
  assert.equal(result.ascendant.sign.code, "kanya");
  assert.equal(result.planets.find((item) => item.body === "sun")?.wholeSignHouse, 9);
  assert.equal(result.planets.find((item) => item.body === "moon")?.wholeSignHouse, 7);
  assert.equal(result.planets.find((item) => item.body === "rahu")?.wholeSignHouse, 5);
  assert.equal(result.planets.find((item) => item.body === "ketu")?.wholeSignHouse, 11);
  assert.equal(result.tithi.paksha, "Krishna");
  assert.equal(result.tithi.number, 11);
  assert.equal(result.tithi.name, "Ekadashi");
  assert.equal(result.releaseStatus, "research_only");
});


test("feeds the Kundli sidereal Moon Nakshatra and Pada consistently into Vimshottari birth Dasha", () => {
  const nakshatraLords = [
    "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury",
    "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury",
    "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury",
  ] as const;

  const birthFixtures = [
    { utcInstant: "1990-05-20T09:05:00.000Z", latitude: 26.9124, longitude: 75.7873 },
    { utcInstant: "2000-01-01T12:00:00.000Z", latitude: 0, longitude: 0 },
    { utcInstant: "2024-04-08T18:00:00.000Z", latitude: -33.8688, longitude: 151.2093 },
  ];

  for (const fixture of birthFixtures) {
    const kundli = calculateKundliResearchPreview(fixture);
    const moon = kundli.planets.find((planet) => planet.body === "moon");
    assert.ok(moon, "Kundli preview must contain the geocentric sidereal Moon");

    const dasha = calculateVimshottariMahadashaPreview({
      birthUtc: fixture.utcInstant,
      siderealMoonLongitudeDegrees: moon.longitudeDegrees,
    });

    assert.equal(dasha.nakshatraIndex, moon.nakshatraIndex);
    assert.equal(dasha.startingLord, nakshatraLords[moon.nakshatraIndex - 1]);
    assert.ok(Math.abs(dasha.nakshatraProgress - (
      (moon.longitudeDegrees - (moon.nakshatraIndex - 1) * (360 / 27)) / (360 / 27)
    )) < 1e-12);
    assert.equal(dasha.periods[0].startUtc, fixture.utcInstant);
    assert.equal(dasha.periods[0].lord, moon.nakshatraIndex === 1 ? "Ketu" : nakshatraLords[moon.nakshatraIndex - 1]);
  }
});

test("all 27 Nakshatra midpoints map to the expected Vimshottari starting lord", () => {
  const lords = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"] as const;
  const span = 360 / 27;
  for (let index = 0; index < 27; index++) {
    const midpoint = (index + 0.5) * span;
    const coordinate = classifySiderealCoordinate(midpoint);
    const dasha = calculateVimshottariMahadashaPreview({
      birthUtc: instant,
      siderealMoonLongitudeDegrees: coordinate.longitudeDegrees,
    });
    assert.equal(dasha.nakshatraIndex, coordinate.nakshatraIndex);
    assert.equal(dasha.startingLord, lords[index % 9]);
  }
});


test("Kundli Nakshatra and Vimshottari lord agree at every exact boundary and epsilon side", () => {
  const lords = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"] as const;
  const span = 360 / 27;
  const epsilon = 1e-8;

  for (let boundaryIndex = 0; boundaryIndex < 27; boundaryIndex++) {
    const boundary = boundaryIndex * span;
    const probes = [
      { longitude: boundary - epsilon, expectedNakshatra: boundaryIndex === 0 ? 27 : boundaryIndex, expectedLord: lords[(boundaryIndex + 26) % 9] },
      { longitude: boundary, expectedNakshatra: boundaryIndex + 1, expectedLord: lords[boundaryIndex % 9] },
      { longitude: boundary + epsilon, expectedNakshatra: boundaryIndex + 1, expectedLord: lords[boundaryIndex % 9] },
    ];

    for (const probe of probes) {
      const coordinate = classifySiderealCoordinate(probe.longitude);
      const dasha = calculateVimshottariMahadashaPreview({
        birthUtc: instant,
        siderealMoonLongitudeDegrees: coordinate.longitudeDegrees,
      });
      assert.equal(coordinate.nakshatraIndex, probe.expectedNakshatra);
      assert.equal(dasha.nakshatraIndex, probe.expectedNakshatra);
      assert.equal(dasha.startingLord, probe.expectedLord);
      assert.equal(dasha.periods[0].lord, probe.expectedLord);
    }
  }
});


test("integrates independently checked Ascendant and planetary references into whole-sign Bhava assignments", () => {
  // Ascendant values are independent Swiss Ephemeris houses_ex(..., 'P') fixtures.
  // Sun/Moon are independent Swiss Moshier geocentric tropical longitude fixtures.
  // Whole-sign Bhava is derived from the resulting sidereal signs; this test
  // checks that the independently sourced inputs flow through the integrated preview.
  const fixtures = [
    {
      utcInstant: "1990-05-20T09:05:00.000Z",
      latitude: 26.9124,
      longitude: 75.7873,
      tropicalAscendant: 179.823035160,
      sun: 59.096070670,
      moon: 1.516777143,
      mercury: 38.330633138,
      venus: 18.401368539,
      mars: 351.951929934,
      jupiter: 100.479007833,
      saturn: 295.148203680,
    },
    {
      utcInstant: "2000-01-01T12:00:00.000Z",
      latitude: 0,
      longitude: 0,
      tropicalAscendant: 11.373899605,
      sun: 280.368919675,
      moon: 223.323775438,
      mercury: 271.889275007,
      venus: 241.565798326,
      mars: 327.963313319,
      jupiter: 25.253030309,
      saturn: 40.395638956,
    },
    {
      utcInstant: "2024-04-08T18:00:00.000Z",
      latitude: -33.8688,
      longitude: 151.2093,
      tropicalAscendant: 350.460301820,
      sun: 19.386208077,
      moon: 19.182674032,
      mercury: 24.807093669,
      venus: 4.427215751,
      mars: 343.040171413,
      jupiter: 49.042597435,
      saturn: 344.453721129,
    },
  ] as const;

  const signIndex = (longitude: number) => Math.floor((((longitude % 360) + 360) % 360) / 30);
  const expectedHouse = (planetLongitude: number, ascendantLongitude: number, ayanamsha: number) =>
    ((signIndex(planetLongitude - ayanamsha) - signIndex(ascendantLongitude - ayanamsha) + 12) % 12) + 1;

  for (const fixture of fixtures) {
    const result = calculateKundliResearchPreview({
      utcInstant: fixture.utcInstant,
      latitude: fixture.latitude,
      longitude: fixture.longitude,
    });
    const ascendantError = Math.abs(
      ((result.ascendant.longitudeDegrees -
        ((fixture.tropicalAscendant - result.ayanamshaDegrees + 360) % 360) + 540) % 360) - 180,
    );
    assert.ok(ascendantError <= 0.01, `sidereal Lagna mismatch at ${fixture.utcInstant}`);

    const angularError = (actual: number, expected: number) =>
      Math.abs(((actual - expected + 540) % 360) - 180);
    for (const body of ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const) {
      const planet = result.planets.find((item) => item.body === body);
      assert.ok(planet, `${body} missing at ${fixture.utcInstant}`);
      const expectedTropical = fixture[body];
      const error = angularError(planet.longitudeDegrees, expectedTropical - result.ayanamshaDegrees);
      const tolerance = body === "moon" ? 0.03 : 0.01;
      assert.ok(error <= tolerance, `${body} longitude mismatch at ${fixture.utcInstant}`);
      assert.equal(
        planet.wholeSignHouse,
        expectedHouse(expectedTropical, fixture.tropicalAscendant, result.ayanamshaDegrees),
        `${body} Bhava mismatch at ${fixture.utcInstant}`,
      );
    }
    assert.equal(result.ascendant.wholeSignHouse, 1);
    assert.equal(result.releaseStatus, "research_only");
  }
});

test("integrates independent mean-node and Ascendant references into Rahu/Ketu whole-sign Bhavas", () => {
  // Mean-node longitudes are independent Swiss Ephemeris Moshier fixtures;
  // Ascendant longitudes are the houses_ex reference fixtures above.
  // The test checks the integrated node-to-Lagna Bhava assignment, not only
  // the 180-degree Rahu/Ketu opposition invariant.
  const fixtures = [
    {
      utcInstant: "1990-05-20T09:05:00.000Z",
      latitude: 26.9124,
      longitude: 75.7873,
      tropicalAscendant: 179.823035160,
      tropicalRahu: 311.080776003717,
    },
    {
      utcInstant: "2000-01-01T12:00:00.000Z",
      latitude: 0,
      longitude: 0,
      tropicalAscendant: 11.373899605,
      tropicalRahu: 125.040646056616,
    },
    {
      utcInstant: "2024-04-08T18:00:00.000Z",
      latitude: -33.8688,
      longitude: 151.2093,
      tropicalAscendant: 350.460301820,
      tropicalRahu: 15.647729883628,
    },
  ] as const;
  const signIndex = (longitude: number) => Math.floor((((longitude % 360) + 360) % 360) / 30);
  const expectedHouse = (planetLongitude: number, ascendantLongitude: number, ayanamsha: number) =>
    ((signIndex(planetLongitude - ayanamsha) - signIndex(ascendantLongitude - ayanamsha) + 12) % 12) + 1;

  for (const fixture of fixtures) {
    const result = calculateKundliResearchPreview({
      utcInstant: fixture.utcInstant,
      latitude: fixture.latitude,
      longitude: fixture.longitude,
    });
    const rahu = result.planets.find((planet) => planet.body === "rahu");
    const ketu = result.planets.find((planet) => planet.body === "ketu");
    assert.ok(rahu, `Rahu missing at ${fixture.utcInstant}`);
    assert.ok(ketu, `Ketu missing at ${fixture.utcInstant}`);
    assert.equal(
      rahu.wholeSignHouse,
      expectedHouse(fixture.tropicalRahu, fixture.tropicalAscendant, result.ayanamshaDegrees),
      `Rahu Bhava mismatch at ${fixture.utcInstant}`,
    );
    assert.equal(
      ketu.wholeSignHouse,
      expectedHouse(fixture.tropicalRahu + 180, fixture.tropicalAscendant, result.ayanamshaDegrees),
      `Ketu Bhava mismatch at ${fixture.utcInstant}`,
    );
  }
});


test("birth input requires canonical UTC instants and rejects ambiguous local or offset timestamps", () => {
  const invalidInstants = [
    "1990-05-20T09:05:00",          // local time with no UTC designator
    "1990-05-20T14:35:00+05:30",    // offset timestamp; caller must normalize to UTC
    "2024-02-30T12:00:00.000Z",     // calendar rollover
    "2024-01-01T12:00:60.000Z",     // unsupported leap-second notation
    "2024-01-01",                   // date without birth time
    "",
  ];
  for (const utcInstant of invalidInstants) {
    assert.throws(
      () => calculateKundliResearchPreview({ utcInstant, latitude: 0, longitude: 0 }),
      /valid UTC birth instant|ISO-8601/,
      `expected strict UTC validation for ${JSON.stringify(utcInstant)}`,
    );
  }
});

test("birth coordinates accept documented geographic extremes and reject non-finite values", () => {
  const geographicEdges = [
    { latitude: -90, longitude: -180 },
    { latitude: -90, longitude: 180 },
    { latitude: 90, longitude: -180 },
    { latitude: 90, longitude: 180 },
    { latitude: 0, longitude: 0 },
  ];
  for (const coordinates of geographicEdges) {
    const result = calculateKundliResearchPreview({ utcInstant: instant, ...coordinates });
    assert.equal(result.coordinates.latitude, coordinates.latitude);
    assert.equal(result.coordinates.longitude, coordinates.longitude);
    assert.ok(Number.isFinite(result.ascendant.longitudeDegrees));
  }

  assert.throws(
    () => calculateKundliResearchPreview({ utcInstant: instant, latitude: Number.NaN, longitude: 0 }),
    /Latitude/,
  );
  assert.throws(
    () => calculateKundliResearchPreview({ utcInstant: instant, latitude: 0, longitude: Number.POSITIVE_INFINITY }),
    /Longitude/,
  );
});


test("integrates D3 Drekkana mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    assert.equal(coordinate.drekkana.rashiSign, Math.floor(coordinate.longitudeDegrees / 30) + 1);
    assert.equal(coordinate.drekkana.rashiDegree, coordinate.degreesInSign);
    assert.equal(coordinate.drekkana.releaseStatus, "research_only");
    assert.equal(coordinate.drekkana.algorithm, "parashari-d3-same-fifth-ninth-equal-decans-v1");
  }
});

test("integrates D4 Chaturthamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateChaturthamsaResearch(
      Math.floor(coordinate.longitudeDegrees / 30) + 1,
      coordinate.degreesInSign,
    );
    assert.deepEqual(coordinate.chaturthamsa, expected);
    assert.equal(coordinate.chaturthamsa.releaseStatus, "research_only");
    assert.equal(coordinate.chaturthamsa.algorithm, "parashari-d4-same-fourth-seventh-tenth-equal-quarters-v1");
  }
});

test("integrates D7 Saptamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateSaptamsaResearch(
      Math.floor(coordinate.longitudeDegrees / 30) + 1,
      coordinate.degreesInSign,
    );
    assert.deepEqual(coordinate.saptamsa, expected);
    assert.equal(coordinate.saptamsa.releaseStatus, "research_only");
    assert.equal(coordinate.saptamsa.algorithm, "parashari-d7-odd-self-even-seventh-seven-equal-parts-v1");
  }
});

test("integrates D10 Dasamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateDasamsaResearch(
      Math.floor(coordinate.longitudeDegrees / 30) + 1,
      coordinate.degreesInSign,
    );
    assert.deepEqual(coordinate.dasamsa, expected);
    assert.equal(coordinate.dasamsa.releaseStatus, "research_only");
    assert.equal(coordinate.dasamsa.algorithm, "parashari-d10-odd-self-even-ninth-ten-equal-parts-v1");
  }
});

test("integrates D12 Dwadasamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateDwadasamsaResearch(
      Math.floor(coordinate.longitudeDegrees / 30) + 1,
      coordinate.degreesInSign,
    );
    assert.deepEqual(coordinate.dwadasamsa, expected);
    assert.equal(coordinate.dwadasamsa.releaseStatus, "research_only");
    assert.equal(coordinate.dwadasamsa.algorithm, "parashari-d12-same-sign-twelve-equal-parts-v1");
  }
});


test("integrates D16 Shodasamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    assert.equal(coordinate.shodasamsa.rashiSign, Math.floor(coordinate.longitudeDegrees / 30) + 1);
    assert.equal(coordinate.shodasamsa.rashiDegree, coordinate.degreesInSign);
    assert.equal(coordinate.shodasamsa.releaseStatus, "research_only");
    assert.equal(coordinate.shodasamsa.algorithm, "parashari-d16-movable-aries-fixed-leo-dual-sagittarius-sixteen-equal-parts-v1");
  }
});


test("integrates D20 Vimsamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateVimsamsaResearch(Math.floor(coordinate.longitudeDegrees / 30) + 1, coordinate.degreesInSign);
    assert.deepEqual(coordinate.vimsamsa, expected);
    assert.equal(coordinate.vimsamsa.releaseStatus, "research_only");
    assert.equal(coordinate.vimsamsa.algorithm, "parashari-d20-movable-aries-fixed-sagittarius-dual-leo-twenty-equal-parts-v1");
  }
});


test("integrates D24 Chaturvimsamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateChaturvimsamsaResearch(Math.floor(coordinate.longitudeDegrees / 30) + 1, coordinate.degreesInSign);
    assert.deepEqual(coordinate.chaturvimsamsa, expected);
    assert.equal(coordinate.chaturvimsamsa.releaseStatus, "research_only");
    assert.equal(coordinate.chaturvimsamsa.algorithm, "parashari-d24-odd-leo-even-cancer-twenty-four-equal-parts-v1");
  }
});


test("integrates D27 Bhamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateBhamsaResearch(Math.floor(coordinate.longitudeDegrees / 30) + 1, coordinate.degreesInSign);
    assert.deepEqual(coordinate.bhamsa, expected);
    assert.equal(coordinate.bhamsa.releaseStatus, "research_only");
    assert.equal(coordinate.bhamsa.algorithm, "parashari-d27-element-fire-aries-earth-cancer-air-libra-water-capricorn-27-equal-parts-v1");
  }
});


test("integrates D30 Trimsamsa mapping for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const expected = calculateTrimsamsaResearch(Math.floor(coordinate.longitudeDegrees / 30) + 1, coordinate.degreesInSign);
    assert.deepEqual(coordinate.trimsamsa, expected);
    assert.equal(coordinate.trimsamsa.releaseStatus, "research_only");
    assert.equal(coordinate.trimsamsa.algorithm, "parashari-d30-odd-even-unequal-five-lord-segments-v1");
  }
});


test("integrates D40 and D45 research mappings for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const sign = Math.floor(coordinate.longitudeDegrees / 30) + 1;
    assert.deepEqual(coordinate.khavedamsa, calculateKhavedamsaResearch(sign, coordinate.degreesInSign));
    assert.deepEqual(coordinate.akshavedamsa, calculateAkshavedamsaResearch(sign, coordinate.degreesInSign));
    assert.equal(coordinate.khavedamsa.releaseStatus, "research_only");
    assert.equal(coordinate.akshavedamsa.releaseStatus, "research_only");
  }
});


test("integrates dual-convention D60 for Lagna and all nine grahas", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  for (const coordinate of [result.ascendant, ...result.planets]) {
    const sign = Math.floor(coordinate.longitudeDegrees / 30) + 1;
    assert.deepEqual(coordinate.shashtiamsa, calculateShashtiamsaResearch(sign, coordinate.degreesInSign));
    assert.equal(coordinate.shashtiamsa.releaseStatus, "research_only");
    assert.match(coordinate.shashtiamsa.birthTimeSensitivityWarning, /birth-time sensitive/);
  }
});


test("builds both chart styles for all sixteen divisional charts and both D60 conventions", () => {
  const result = calculateKundliResearchPreview({ utcInstant: instant, latitude: 26.9124, longitude: 75.7873 });
  const divisions = ["1", "2", "3", "4", "7", "9", "10", "12", "16", "20", "24", "27", "30", "40", "45", "60"];
  for (const division of divisions) {
    const layouts = result.vargaChartLayouts[division];
    assert.ok(layouts, `missing D${division} layouts`);
    assert.equal(layouts.northIndian.cells.length, 12);
    assert.equal(layouts.southIndian.cells.length, 16);
    assert.equal(layouts.northIndian.cells.flatMap((cell) => cell.placements).length, 10);
    assert.equal(layouts.southIndian.cells.flatMap((cell) => cell.placements).length, 10);
  }
  assert.ok(result.vargaChartLayouts["60"].alternateNorthIndian);
  assert.ok(result.vargaChartLayouts["60"].alternateSouthIndian);
  assert.equal(result.vargaChartLayouts["60"].alternateNorthIndian?.cells.flatMap((cell) => cell.placements).length, 10);
  assert.equal(result.vargaChartLayouts["60"].alternateSouthIndian?.cells.flatMap((cell) => cell.placements).length, 10);
});


test("integrated sidereal grahas and Lagna preserve independent Swiss tropical reference fixtures across epochs", () => {
  // Swiss Ephemeris 2.10.03 Moshier apparent geocentric tropical longitudes
  // and independent houses_ex Ascendant fixtures. The selected mean-Lahiri
  // convention is applied by the Kundli calculation under test; this verifies
  // the complete tropical-to-sidereal wiring at each independently sampled epoch.
  const fixtures = [
    {
      utc: "1990-05-20T09:05:00.000Z",
      latitude: 26.9124,
      longitude: 75.7873,
      ascendantTropical: 179.823035160,
      tropical: {
        sun: 59.096070670,
        moon: 1.516777143,
        mercury: 38.330633138,
        venus: 18.401368539,
        mars: 351.951929934,
        jupiter: 100.479007833,
        saturn: 295.148203680,
      },
    },
    {
      utc: "2000-01-01T12:00:00.000Z",
      latitude: 0,
      longitude: 0,
      ascendantTropical: 11.373899605,
      tropical: {
        sun: 280.368919675,
        moon: 223.323775438,
        mercury: 271.889275007,
        venus: 241.565798326,
        mars: 327.963313319,
        jupiter: 25.253030309,
        saturn: 40.395638956,
      },
    },
    {
      utc: "2024-04-08T18:00:00.000Z",
      latitude: -33.8688,
      longitude: 151.2093,
      ascendantTropical: 350.460301820,
      tropical: {
        sun: 19.386208077,
        moon: 19.182674032,
        mercury: 24.807093669,
        venus: 4.427215751,
        mars: 343.040171413,
        jupiter: 49.042597435,
        saturn: 344.453721129,
      },
    },
  ] as const;
  const normalize = (value: number) => ((value % 360) + 360) % 360;
  const angularDifference = (actual: number, expected: number) =>
    Math.abs(((actual - expected + 540) % 360) - 180);

  for (const fixture of fixtures) {
    const result = calculateKundliResearchPreview({
      utcInstant: fixture.utc,
      latitude: fixture.latitude,
      longitude: fixture.longitude,
    });
    const expectedLagna = normalize(fixture.ascendantTropical - result.ayanamshaDegrees);
    assert.ok(
      angularDifference(result.ascendant.longitudeDegrees, expectedLagna) <= 0.01,
      `sidereal Lagna mismatch at ${fixture.utc}`,
    );
    for (const [body, tropicalLongitude] of Object.entries(fixture.tropical)) {
      const placement = result.planets.find((planet) => planet.body === body);
      assert.ok(placement, `missing ${body} at ${fixture.utc}`);
      const expectedSidereal = normalize(tropicalLongitude - result.ayanamshaDegrees);
      assert.ok(
        angularDifference(placement.longitudeDegrees, expectedSidereal) <= 0.01,
        `${body} sidereal longitude mismatch at ${fixture.utc}`,
      );
    }
    assert.equal(result.releaseStatus, "research_only");
  }
});


test("research Kundli positions cross-check independent Swiss standard true-Lahiri sidereal fixtures", () => {
  // Swiss Ephemeris 2.10.03, Moshier, standard SIDM_LAHIRI:
  // calc_ut(..., FLG_MOSEPH | FLG_SIDEREAL) and houses_ex(..., FLG_SIDEREAL).
  // This is a 20-arcsecond cross-model regression envelope, not a production
  // precision claim: the current preview still uses its declared linear mean
  // Lahiri scalar, so true-vs-mean nutation differences are expected.
  const fixtures = [
    {
      utc: "1990-05-20T09:05:00.000Z",
      latitude: 26.9124,
      longitude: 75.7873,
      expected: {
        lagna: 156.097077982,
        sun: 35.370113491,
        moon: 337.790819964,
        mercury: 14.604675959,
        venus: 354.675411360,
        mars: 328.225972755,
        jupiter: 76.753050654,
        saturn: 271.422246501,
      },
    },
    {
      utc: "2000-01-01T12:00:00.000Z",
      latitude: 0,
      longitude: 0,
      expected: {
        lagna: 347.520677119,
        sun: 256.515697189,
        moon: 199.470552952,
        mercury: 248.036052521,
        venus: 217.712575840,
        mars: 304.110090832,
        jupiter: 1.399807823,
        saturn: 16.542416470,
      },
    },
    {
      utc: "2024-04-08T18:00:00.000Z",
      latitude: -33.8688,
      longitude: 151.2093,
      expected: {
        lagna: 326.265662297,
        sun: 355.191568554,
        moon: 354.988034509,
        mercury: 0.612454147,
        venus: 340.232576228,
        mars: 318.845531891,
        jupiter: 24.847957913,
        saturn: 320.259081606,
      },
    },
  ] as const;

  const angularDifference = (actual: number, expected: number) =>
    Math.abs(((actual - expected + 540) % 360) - 180);

  for (const fixture of fixtures) {
    const result = calculateKundliResearchPreview({
      utcInstant: fixture.utc,
      latitude: fixture.latitude,
      longitude: fixture.longitude,
    });

    const lagnaError = angularDifference(result.ascendant.longitudeDegrees, fixture.expected.lagna);
    const fixtureErrors: Record<string, number> = { lagna: lagnaError };
    const maxErrorDegrees = 20 / 3600;
    assert.ok(lagnaError <= maxErrorDegrees, `Swiss true-Lahiri Lagna envelope exceeded at ${fixture.utc}: ${lagnaError * 3600} arcsec`);
    const expectedLagnaClass = classifySiderealCoordinate(fixture.expected.lagna);
    assert.equal(result.ascendant.sign.code, expectedLagnaClass.sign.code);
    assert.equal(result.ascendant.nakshatra, expectedLagnaClass.nakshatra);
    assert.equal(result.ascendant.pada, expectedLagnaClass.pada);

    for (const body of ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const) {
      const placement = result.planets.find((planet) => planet.body === body);
      assert.ok(placement, `${body} missing at ${fixture.utc}`);
      const expectedLongitude = fixture.expected[body];
      const error = angularDifference(placement.longitudeDegrees, expectedLongitude);
      fixtureErrors[body] = error;
      const tolerance = maxErrorDegrees;
      assert.ok(
        error <= tolerance,
        `Swiss true-Lahiri ${body} envelope exceeded at ${fixture.utc}: ${(error * 3600).toFixed(4)} arcsec (limit 20 arcsec)`,
      );

      const expectedClass = classifySiderealCoordinate(expectedLongitude);
      assert.equal(placement.sign.code, expectedClass.sign.code, `${body} Rashi mismatch at ${fixture.utc}`);
      assert.equal(placement.nakshatra, expectedClass.nakshatra, `${body} Nakshatra mismatch at ${fixture.utc}`);
      assert.equal(placement.pada, expectedClass.pada, `${body} Pada mismatch at ${fixture.utc}`);
    }
    const errors = Object.values(fixtureErrors);
    const rms = Math.sqrt(errors.reduce((sum, value) => sum + value * value, 0) / errors.length);
    console.info("Swiss Lahiri fixture error report", {
      utc: fixture.utc,
      errorsArcseconds: Object.fromEntries(Object.entries(fixtureErrors).map(([key, value]) => [key, Number((value * 3600).toFixed(4))])),
      maxArcseconds: Number((Math.max(...errors) * 3600).toFixed(4)),
      rmsArcseconds: Number((rms * 3600).toFixed(4)),
    });
    assert.equal(result.releaseStatus, "research_only");
  }
});
