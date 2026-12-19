import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  JPL_DE441_1982_1983_REFERENCE_MANIFEST,
  JPL_DE441_HORIZONS_CAPTURE_PROTOCOL,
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
