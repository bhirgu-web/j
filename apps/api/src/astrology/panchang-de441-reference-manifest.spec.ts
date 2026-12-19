import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  JPL_DE441_1982_1983_REFERENCE_MANIFEST,
  JPL_DE441_HORIZONS_CAPTURE_PROTOCOL,
  validateDe441Capture,
} from "./panchang-de441-reference-manifest";
import { SWISS_MOSEPH_1982_1983_REFERENCE_ROOTS } from "./panchang-independent-root-reference";

test("DE441 manifest registers the same ten historical event identities without importing Moshier roots", () => {
  const ids = JPL_DE441_1982_1983_REFERENCE_MANIFEST.map(event => event.eventId);
  assert.equal(ids.length, 10);
  assert.equal(new Set(ids).size, 10);
  assert.deepEqual([...ids].sort(), SWISS_MOSEPH_1982_1983_REFERENCE_ROOTS.map(root => root.eventId).sort());
  assert.ok(JPL_DE441_1982_1983_REFERENCE_MANIFEST.every(event => event.capture.ephemerisId === null));
  assert.ok(JPL_DE441_1982_1983_REFERENCE_MANIFEST.every(event => event.capture.tdbRoot === null));
});

test("DE441 captures remain pending until every provenance and root field is explicitly supplied", () => {
  const requiredFields = [
    "tdbRoot", "ttRoot", "ut1Root", "utcRoot",
    "rootBracketStartTdb", "rootBracketEndTdb", "rootResidualArcseconds",
    "solverAndTolerance", "horizonsRequest", "responseArtifactSha256",
    "ephemerisId", "targetId", "centerId", "referencePlaneAndFrame",
    "correctionModel", "timeScaleConversionSource", "deltaTAndEopVersion",
    "leapSecondTableVersion", "reviewer", "reviewedAtUtc",
  ] as const;

  for (const event of JPL_DE441_1982_1983_REFERENCE_MANIFEST) {
    assert.equal(event.capture.status, "pending_capture");
    for (const field of requiredFields) {
      assert.equal(event.capture[field], null, `${event.eventId}: ${field} must not be fabricated`);
    }
    if (event.kind === "solar_ingress") {
      assert.ok(event.targetRashiBoundary);
      assert.equal(event.capture.lahiriDefinitionVersion, null);
    }
  }
});

test("DE441 protocol pins geocenter and TDB but labels the request template as unreviewed", () => {
  assert.equal(JPL_DE441_HORIZONS_CAPTURE_PROTOCOL.ephemeris, "DE441");
  assert.equal(JPL_DE441_HORIZONS_CAPTURE_PROTOCOL.center, "Earth geocenter (500@399)");
  assert.equal(JPL_DE441_HORIZONS_CAPTURE_PROTOCOL.canonicalTimeScale, "TDB");
  assert.match(JPL_DE441_HORIZONS_CAPTURE_PROTOCOL.queryTemplateWarning, /must be reviewed/);
  assert.equal(JPL_DE441_HORIZONS_CAPTURE_PROTOCOL.researchOnly, true);
});


test("pending DE441 manifest entries pass only as explicitly empty captures", () => {
  for (const event of JPL_DE441_1982_1983_REFERENCE_MANIFEST) {
    assert.deepEqual(validateDe441Capture(event), []);
  }
});

test("capture promotion requires DE441 identity, provenance, ordered bracket and checksum", () => {
  const event = JPL_DE441_1982_1983_REFERENCE_MANIFEST[0];
  const captured = {
    ...event,
    capture: {
      ...event.capture,
      status: "captured_pending_review" as const,
      tdbRoot: "1982-12-15T09:18:00.000",
      ttRoot: "1982-12-15T09:18:00.000",
      rootBracketStartTdb: "1982-12-15T09:17:00.000",
      rootBracketEndTdb: "1982-12-15T09:19:00.000",
      rootResidualArcseconds: 0.0001,
      solverAndTolerance: "Brent; test tolerance",
      horizonsRequest: "https://example.invalid/test-request",
      responseArtifactSha256: "a".repeat(64),
      ephemerisId: "DE441" as const,
      targetId: "301",
      centerId: "500@399" as const,
      referencePlaneAndFrame: "Test frame; replace with reviewed Horizons settings",
      correctionModel: "Test correction; replace with reviewed Horizons settings",
      timeScaleConversionSource: "Test-only TDB-to-TT conversion provenance",
    },
  };
  assert.deepEqual(validateDe441Capture(captured), []);

  const invalid = {
    ...captured,
    capture: {
      ...captured.capture,
      ephemerisId: null,
      centerId: null,
      rootBracketStartTdb: "1982-12-15T09:19:00.000",
      rootBracketEndTdb: "1982-12-15T09:17:00.000",
      responseArtifactSha256: "not-a-checksum",
    },
  };
  const errors = validateDe441Capture(invalid);
  assert.ok(errors.some(error => /ephemeris must be DE441/.test(error)));
  assert.ok(errors.some(error => /center must be Earth geocenter/.test(error)));
  assert.ok(errors.some(error => /checksum/.test(error)));
  assert.ok(errors.some(error => /strictly ordered/.test(error)));
});

test("rejects invalid TDB calendars, sub-millisecond precision, and equal instants with different formatting", () => {
  const event = JPL_DE441_1982_1983_REFERENCE_MANIFEST[0];
  const captured = {
    ...event,
    capture: {
      ...event.capture,
      status: "captured_pending_review" as const,
      tdbRoot: "1982-12-15T09:18:00.100",
      ttRoot: "1982-12-15T09:18:00.100",
      rootBracketStartTdb: "1982-12-15T09:17:00.000",
      rootBracketEndTdb: "1982-12-15T09:19:00.000",
      rootResidualArcseconds: 0.0001,
      solverAndTolerance: "Brent; test tolerance",
      horizonsRequest: "https://example.invalid/test-request",
      responseArtifactSha256: "c".repeat(64),
      ephemerisId: "DE441" as const,
      targetId: "301",
      centerId: "500@399" as const,
      referencePlaneAndFrame: "Test frame",
      correctionModel: "Test correction",
      timeScaleConversionSource: "Test-only conversion provenance",
    },
  };
  assert.deepEqual(validateDe441Capture(captured), []);

  const invalidCalendar = {
    ...captured,
    capture: { ...captured.capture, tdbRoot: "1982-02-30T09:18:00.100" },
  };
  assert.ok(validateDe441Capture(invalidCalendar).some(error => /valid timezone-free TDB timestamp/.test(error)));

  const excessivePrecision = {
    ...captured,
    capture: { ...captured.capture, tdbRoot: "1982-12-15T09:18:00.100123" },
  };
  assert.ok(validateDe441Capture(excessivePrecision).some(error => /at most millisecond precision/.test(error)));

  const sameInstant = {
    ...captured,
    capture: {
      ...captured.capture,
      rootBracketStartTdb: "1982-12-15T09:17:00.1",
      rootBracketEndTdb: "1982-12-15T09:17:00.100",
    },
  };
  assert.ok(validateDe441Capture(sameInstant).some(error => /strictly ordered/.test(error)));
});

test("solar-ingress capture cannot be reviewed without Lahiri convention and reviewer provenance", () => {
  const event = JPL_DE441_1982_1983_REFERENCE_MANIFEST.find(item => item.kind === "solar_ingress");
  assert.ok(event);
  const reviewed = {
    ...event,
    capture: {
      ...event.capture,
      status: "reviewed" as const,
      tdbRoot: "1982-12-15T09:18:00.000",
      ttRoot: "1982-12-15T09:18:00.000",
      rootBracketStartTdb: "1982-12-15T09:17:00.000",
      rootBracketEndTdb: "1982-12-15T09:19:00.000",
      rootResidualArcseconds: 0.0001,
      solverAndTolerance: "Brent; test tolerance",
      horizonsRequest: "https://example.invalid/test-request",
      responseArtifactSha256: "b".repeat(64),
      ephemerisId: "DE441" as const,
      targetId: "10",
      centerId: "500@399" as const,
      referencePlaneAndFrame: "Test frame",
      correctionModel: "Test correction",
      timeScaleConversionSource: "Test-only conversion provenance",
    },
  };
  const errors = validateDe441Capture(reviewed);
  assert.ok(errors.some(error => /Lahiri definition/.test(error)));
  assert.ok(errors.some(error => /requires reviewer/.test(error)));
  assert.ok(errors.some(error => /review timestamp/.test(error)));
});

test("reviewed DE441 captures require a real UTC review timestamp and nonblank reviewer", () => {
  const event = JPL_DE441_1982_1983_REFERENCE_MANIFEST.find(item => item.kind === "solar_ingress");
  assert.ok(event);
  const reviewed = {
    ...event,
    capture: {
      ...event.capture,
      status: "reviewed" as const,
      tdbRoot: "1982-12-15T09:18:00.000",
      ttRoot: "1982-12-15T09:18:00.000",
      rootBracketStartTdb: "1982-12-15T09:17:00.000",
      rootBracketEndTdb: "1982-12-15T09:19:00.000",
      rootResidualArcseconds: 0.0001,
      solverAndTolerance: "Brent; test tolerance",
      horizonsRequest: "https://example.invalid/test-request",
      responseArtifactSha256: "d".repeat(64),
      ephemerisId: "DE441" as const,
      targetId: "10",
      centerId: "500@399" as const,
      referencePlaneAndFrame: "Test frame",
      correctionModel: "Test correction",
      timeScaleConversionSource: "Test-only conversion provenance",
      lahiriDefinitionVersion: "test-lahiri-v1",
      reviewer: "Independent reviewer",
      reviewedAtUtc: "2026-12-19T12:30:00.000Z",
    },
  };
  assert.deepEqual(validateDe441Capture(reviewed), []);

  assert.ok(validateDe441Capture({
    ...reviewed,
    capture: { ...reviewed.capture, reviewedAtUtc: "2026-02-30T12:30:00.000Z" },
  }).some(error => /valid calendar date and time/.test(error)));

  assert.ok(validateDe441Capture({
    ...reviewed,
    capture: { ...reviewed.capture, reviewer: "   " },
  }).some(error => /requires reviewer/.test(error)));
});

test("UT1 and UTC roots must use their own valid timestamp representations", () => {
  const event = JPL_DE441_1982_1983_REFERENCE_MANIFEST[0];
  const captured = {
    ...event,
    capture: {
      ...event.capture,
      status: "captured_pending_review" as const,
      tdbRoot: "1982-12-15T09:18:00.100",
      ttRoot: "1982-12-15T09:18:00.100",
      ut1Root: "1982-12-15T09:18:00.100",
      utcRoot: "1982-12-15T09:18:00.100Z",
      rootBracketStartTdb: "1982-12-15T09:17:00.000",
      rootBracketEndTdb: "1982-12-15T09:19:00.000",
      rootResidualArcseconds: 0.0001,
      solverAndTolerance: "Brent; test tolerance",
      horizonsRequest: "https://example.invalid/test-request",
      responseArtifactSha256: "e".repeat(64),
      ephemerisId: "DE441" as const,
      targetId: "301",
      centerId: "500@399" as const,
      referencePlaneAndFrame: "Test frame",
      correctionModel: "Test correction",
      timeScaleConversionSource: "Test-only conversion provenance",
      deltaTAndEopVersion: "test-eop-v1",
      leapSecondTableVersion: "test-leaps-v1",
    },
  };
  assert.deepEqual(validateDe441Capture(captured), []);

  assert.ok(validateDe441Capture({
    ...captured,
    capture: { ...captured.capture, ut1Root: "1982-02-30T09:18:00.100" },
  }).some(error => /UT1 root must be a valid/.test(error)));

  assert.ok(validateDe441Capture({
    ...captured,
    capture: { ...captured.capture, utcRoot: "1982-02-30T09:18:00.100Z" },
  }).some(error => /UTC root must contain a valid calendar date and time/.test(error)));
});

test("capture rejects whitespace-only required and conditional provenance", () => {
  const event = JPL_DE441_1982_1983_REFERENCE_MANIFEST.find(item => item.kind === "solar_ingress");
  assert.ok(event);
  const capture = {
    ...event.capture,
    status: "captured_pending_review" as const,
    tdbRoot: "1982-12-15T09:18:00.000",
    ttRoot: "1982-12-15T09:18:00.000",
    ut1Root: "1982-12-15T09:18:00.000",
    utcRoot: "1982-12-15T09:18:00.000Z",
    rootBracketStartTdb: "1982-12-15T09:17:00.000",
    rootBracketEndTdb: "1982-12-15T09:19:00.000",
    rootResidualArcseconds: 0,
    solverAndTolerance: "test solver",
    horizonsRequest: "test request",
    responseArtifactSha256: "a".repeat(64),
    ephemerisId: "DE441" as const,
    targetId: "10",
    centerId: "500@399" as const,
    referencePlaneAndFrame: "test frame",
    correctionModel: "test correction",
    timeScaleConversionSource: "test conversion",
    deltaTAndEopVersion: "test EOP",
    leapSecondTableVersion: "test leaps",
    lahiriDefinitionVersion: "test Lahiri",
  };
  assert.deepEqual(validateDe441Capture({ ...event, capture }), []);
  for (const field of ["solverAndTolerance", "horizonsRequest", "targetId",
    "referencePlaneAndFrame", "correctionModel", "timeScaleConversionSource"] as const) {
    assert.ok(validateDe441Capture({ ...event, capture: { ...capture, [field]: " \\t " } })
      .some(error => error === `capture requires ${field}`));
  }
  for (const [field, message] of [
    ["deltaTAndEopVersion", "UT1 root requires pinned Delta-T/EOP provenance"],
    ["leapSecondTableVersion", "UTC root requires pinned leap-second provenance"],
    ["lahiriDefinitionVersion", "solar ingress requires a versioned Lahiri definition"],
  ] as const) {
    assert.ok(validateDe441Capture({ ...event, capture: { ...capture, [field]: "   " } })
      .includes(message));
  }
});
