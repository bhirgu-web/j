import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  CalculationContractError,
  CalculationProvenance,
  validateCalculationProvenance,
} from "./calculation-contract";

function validPanchang(): CalculationProvenance {
  return {
    calculationId: "calc-test-001",
    schemaVersion: "1.0.0",
    calculationVersion: "panchang-research-0.1.0",
    profile: {
      domain: "panchang",
      profileId: "local-location-lahiri",
      profileVersion: "1.0.0",
      releaseStatus: "research_only",
      panchangKind: "local_location",
    },
    utcInstant: "2024-01-01T00:00:00.000Z",
    localInput: {
      date: "2024-01-01",
      time: "05:30:00",
      timeZone: "Asia/Kolkata",
      utcOffsetSeconds: 19800,
    },
    location: {
      latitude: 26.9124,
      longitude: 75.7873,
      elevationMeters: 430,
      sourceProvider: "government_registry",
      sourceReference: "fixture:jaipur-001",
    },
    provider: { name: "astronomy-engine", version: "2.1.19" },
    conventions: {
      zodiac: "sidereal",
      ayanamsha: "lahiri-research",
      ayanamshaVersion: "research-v1",
      lunarNode: "not_applicable",
      calendarRuleSet: "local-panchang-research-v1",
      boundaryPolicy: "transition-instant-inclusive-next-period",
      roundingPolicy: "retain-full-precision-internally",
    },
    warnings: ["Research-only fixture."],
    limitations: ["Not practitioner-approved."],
    generatedAtUtc: "2024-01-01T00:00:01.000Z",
  };
}

test("accepts a complete local-location Panchang provenance envelope", () => {
  const input = validPanchang();
  assert.equal(validateCalculationProvenance(input), input);
});

test("requires explicit Panchang profile separation", () => {
  const input = validPanchang();
  input.profile.panchangKind = undefined;
  assert.throws(() => validateCalculationProvenance(input), CalculationContractError);
});

test("does not allow a Kundli profile to masquerade as a Panchang profile", () => {
  const input = validPanchang();
  input.profile.domain = "kundli";
  assert.throws(() => validateCalculationProvenance(input), CalculationContractError);
});

test("rejects non-canonical UTC instants and missing local timezone", () => {
  const badInstant = validPanchang();
  badInstant.utcInstant = "2024-01-01T05:30:00+05:30";
  assert.throws(() => validateCalculationProvenance(badInstant), /canonical ISO-8601 UTC/);

  const badZone = validPanchang();
  badZone.localInput.timeZone = "Mars/Olympus";
  assert.throws(() => validateCalculationProvenance(badZone), /valid IANA timezone/);
});

test("rejects guessed or out-of-range coordinates and missing source provenance", () => {
  const badLatitude = validPanchang();
  badLatitude.location.latitude = 91;
  assert.throws(() => validateCalculationProvenance(badLatitude), /Latitude/);

  const missingSource = validPanchang();
  missingSource.location.sourceReference = "";
  assert.throws(() => validateCalculationProvenance(missingSource), /Location source reference/);
});

test("requires explicit calculation conventions and warning/limitation arrays", () => {
  const noBoundary = validPanchang();
  noBoundary.conventions.boundaryPolicy = "";
  assert.throws(() => validateCalculationProvenance(noBoundary), /Boundary policy/);

  const noWarnings = validPanchang();
  (noWarnings as { warnings: unknown }).warnings = null;
  assert.throws(() => validateCalculationProvenance(noWarnings), /Warnings and limitations/);
});

test("accepts a separately identified Rashtriya Panchang profile", () => {
  const input = validPanchang();
  input.profile.profileId = "rashtriya-central-station";
  input.profile.panchangKind = "rashtriya_central_station";
  assert.equal(validateCalculationProvenance(input).profile.panchangKind, "rashtriya_central_station");
});


test("accepts fractional UTC milliseconds when local civil input is second-precision", () => {
  const input = validPanchang();
  input.utcInstant = "2024-01-01T00:00:00.500Z";
  assert.equal(validateCalculationProvenance(input).utcInstant, input.utcInstant);
});

test("rejects a local civil time or offset inconsistent with the canonical UTC instant", () => {
  const wrongWallClock = validPanchang();
  wrongWallClock.localInput.time = "06:30:00";
  assert.throws(() => validateCalculationProvenance(wrongWallClock), /does not match/);

  const wrongOffset = validPanchang();
  wrongOffset.localInput.utcOffsetSeconds = 0;
  assert.throws(() => validateCalculationProvenance(wrongOffset), /offset does not match/);
});


test("rejects oversized or malformed warning and limitation metadata", () => {
  const tooManyWarnings = validPanchang();
  tooManyWarnings.warnings = Array.from({ length: 101 }, () => "warning");
  assert.throws(() => validateCalculationProvenance(tooManyWarnings), /warnings must contain at most 100/);

  const blankLimitation = validPanchang();
  blankLimitation.limitations = ["   "];
  assert.throws(() => validateCalculationProvenance(blankLimitation), /limitations entries must be non-empty strings/);

  const longWarning = validPanchang();
  longWarning.warnings = ["x".repeat(1001)];
  assert.throws(() => validateCalculationProvenance(longWarning), /warnings entries must be non-empty strings/);
});


test("rejects nonexistent wall-clock times during a daylight-saving spring gap", () => {
  const input = validPanchang();
  input.utcInstant = "2024-03-10T07:30:00.000Z";
  input.localInput = {
    date: "2024-03-10",
    time: "02:30:00",
    timeZone: "America/New_York",
    utcOffsetSeconds: -18000,
  };
  assert.throws(
    () => validateCalculationProvenance(input),
    /does not match the supplied UTC instant/,
  );
});

test("uses the explicit UTC offset to distinguish repeated daylight-saving fall-back times", () => {
  const daylightOccurrence = validPanchang();
  daylightOccurrence.utcInstant = "2024-11-03T05:30:00.000Z";
  daylightOccurrence.localInput = {
    date: "2024-11-03",
    time: "01:30:00",
    timeZone: "America/New_York",
    utcOffsetSeconds: -14400,
  };
  assert.equal(validateCalculationProvenance(daylightOccurrence), daylightOccurrence);

  const standardOccurrence = validPanchang();
  standardOccurrence.utcInstant = "2024-11-03T06:30:00.000Z";
  standardOccurrence.localInput = {
    date: "2024-11-03",
    time: "01:30:00",
    timeZone: "America/New_York",
    utcOffsetSeconds: -18000,
  };
  assert.equal(validateCalculationProvenance(standardOccurrence), standardOccurrence);

  const wrongOccurrenceOffset = validPanchang();
  wrongOccurrenceOffset.utcInstant = "2024-11-03T06:30:00.000Z";
  wrongOccurrenceOffset.localInput = {
    date: "2024-11-03",
    time: "01:30:00",
    timeZone: "America/New_York",
    utcOffsetSeconds: -14400,
  };
  assert.throws(
    () => validateCalculationProvenance(wrongOccurrenceOffset),
    /offset does not match/,
  );
});


test("rejects unsupported zodiac and lunar-node convention values at runtime", () => {
  const badZodiac = validPanchang();
  (badZodiac.conventions as { zodiac: string }).zodiac = "sidereal-ish";
  assert.throws(() => validateCalculationProvenance(badZodiac), /Zodiac convention/);

  const badNode = validPanchang();
  (badNode.conventions as { lunarNode: string }).lunarNode = "oscillating";
  assert.throws(() => validateCalculationProvenance(badNode), /Lunar-node convention/);
});

test("rejects blank optional convention identifiers instead of retaining ambiguous metadata", () => {
  const badAyanamsha = validPanchang();
  badAyanamsha.conventions.ayanamsha = "   ";
  assert.throws(() => validateCalculationProvenance(badAyanamsha), /Ayanamsha is required/);

  const badCalendarRule = validPanchang();
  badCalendarRule.conventions.calendarRuleSet = "";
  assert.throws(() => validateCalculationProvenance(badCalendarRule), /Calendar rule set is required/);
});
