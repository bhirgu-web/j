import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { refineHorizonsSampleRoot, type HorizonsCaptureInput } from "./panchang-de441-horizons-capture";

function fixture(overrides: Partial<HorizonsCaptureInput> = {}): HorizonsCaptureInput {
  const raw = Buffer.from("SYNTHETIC TEST RESPONSE - NOT JPL DATA", "utf8");
  return {
    captureMode: "offline-preserved-response",
    reviewedConfiguration: true,
    eventId: "synthetic-new-moon",
    eventKind: "new_moon",
    ephemerisId: "DE441",
    targetId: "301,10",
    centerId: "500@399",
    referencePlaneAndFrame: "synthetic test frame",
    correctionModel: "synthetic test correction",
    requestUrl: "https://example.invalid/synthetic-test-only",
    retrievedAtUtc: "2026-12-19T00:00:00Z",
    responseHeader: "SYNTHETIC TEST HEADER",
    rawResponseBase64: raw.toString("base64"),
    responseSha256: createHash("sha256").update(raw).digest("hex"),
    angleConvention: "synthetic geocentric longitude difference",
    targetAngleDegrees: 360,
    samples: [
      { tdb: "1982-12-15T00:00:00", angleDegrees: 359.5 },
      { tdb: "1982-12-15T00:10:00", angleDegrees: 0.5 },
    ],
    ...overrides,
  };
}

test("unwraps a 360-degree discontinuity and interpolates the sample crossing", () => {
  const result = refineHorizonsSampleRoot(fixture());
  assert.equal(result.tdbRoot, "1982-12-15T00:05:00.000");
  assert.equal(result.bracketWidthSeconds, 600);
  assert.equal(result.method, "linear interpolation between preserved samples");
  assert.ok(result.limitations.length >= 5);
});

test("normalizes a zero-degree target across the 360-degree wrap", () => {
  const result = refineHorizonsSampleRoot(fixture({
    targetAngleDegrees: 0,
    samples: [
      { tdb: "1982-12-15T00:00:00", angleDegrees: 359.5 },
      { tdb: "1982-12-15T00:10:00", angleDegrees: 0.5 },
    ],
  }));
  assert.equal(result.tdbRoot, "1982-12-15T00:05:00.000");
  assert.equal(result.bracketWidthSeconds, 600);
});

test("counts an exact interior sample as one root, not two adjacent crossings", () => {
  const result = refineHorizonsSampleRoot(fixture({
    samples: [
      { tdb: "1982-12-15T00:00:00", angleDegrees: 359 },
      { tdb: "1982-12-15T00:05:00", angleDegrees: 0 },
      { tdb: "1982-12-15T00:10:00", angleDegrees: 1 },
    ],
  }));
  assert.equal(result.tdbRoot, "1982-12-15T00:05:00.000");
  assert.equal(result.bracketWidthSeconds, 300);
  assert.equal(result.interpolationFraction, 1);
});

test("rejects a response whose preserved-byte checksum does not match", () => {
  assert.throws(() => refineHorizonsSampleRoot(fixture({ responseSha256: "0".repeat(64) })), /checksum mismatch/);
});

test("rejects unreviewed capture settings and wrong ephemeris/center", () => {
  assert.throws(() => refineHorizonsSampleRoot(fixture({ reviewedConfiguration: false })), /explicitly reviewed/);
  assert.throws(() => refineHorizonsSampleRoot(fixture({ ephemerisId: "DE440" as "DE441" })), /DE441/);
  assert.throws(() => refineHorizonsSampleRoot(fixture({ centerId: "500@10" as "500@399" })), /geocenter/);
});

test("rejects unordered, invalid, or ambiguous samples", () => {
  assert.throws(() => refineHorizonsSampleRoot(fixture({ samples: [
    { tdb: "1982-12-15T00:10:00", angleDegrees: 1 },
    { tdb: "1982-12-15T00:00:00", angleDegrees: -1 },
  ] })), /strictly increasing/);
  assert.throws(() => refineHorizonsSampleRoot(fixture({ samples: [
    { tdb: "1982-02-30T00:00:00", angleDegrees: 359 },
    { tdb: "1982-12-15T00:10:00", angleDegrees: 1 },
  ] })), /Invalid TDB/);
  assert.throws(() => refineHorizonsSampleRoot(fixture({ samples: [
    { tdb: "1982-12-15T00:00:00", angleDegrees: 359 },
    { tdb: "1982-12-15T00:10:00", angleDegrees: 1 },
    { tdb: "1982-12-15T00:20:00", angleDegrees: 359 },
  ] })), /exactly one target crossing/);
});

test("requires time-scale labels and capture provenance", () => {
  assert.throws(() => refineHorizonsSampleRoot(fixture({ samples: [
    { tdb: "1982-12-15T00:00:00Z", angleDegrees: 359 },
    { tdb: "1982-12-15T00:10:00", angleDegrees: 1 },
  ] })), /timezone-free/);
  assert.throws(() => refineHorizonsSampleRoot(fixture({ requestUrl: "" })), /requestUrl is required/);
  assert.throws(() => refineHorizonsSampleRoot(fixture({ samples: [
    { tdb: "1982-12-15T00:00:00.123456", angleDegrees: 359 },
    { tdb: "1982-12-15T00:10:00.000", angleDegrees: 1 },
  ] })), /timezone-free ISO calendar text/);
});


test("rejects coarse brackets that could disguise a daily sample as an event root", () => {
  assert.throws(() => refineHorizonsSampleRoot(fixture({
    samples: [
      { tdb: "1982-12-15T00:00:00", angleDegrees: 359 },
      { tdb: "1982-12-15T02:00:00", angleDegrees: 1 },
    ],
  })), /no wider than one hour/);
});
