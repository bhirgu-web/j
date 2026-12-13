import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";

const instant = new Date("2000-01-01T12:00:00.000Z");

test("astronomical provider returns finite geocentric tropical positions for supported bodies", () => {
  for (const body of ["sun","moon","mercury","venus","mars","jupiter","saturn"] as const) {
    const result = calculateGeocentricTropicalLongitude(body, instant);
    assert.equal(result.body, body);
    assert.ok(Number.isFinite(result.longitudeDegrees));
    assert.ok(result.longitudeDegrees >= 0 && result.longitudeDegrees < 360);
    assert.ok(Number.isFinite(result.latitudeDegrees));
    assert.equal(result.frame, "geocentric_true_ecliptic_of_date");
    assert.equal(result.zodiac, "tropical");
    assert.equal(result.provider, "astronomy-engine");
    assert.equal(result.providerVersion, "2.1.19");
    assert.equal(result.aberrationCorrected, body !== "moon");
  }
});

test("astronomical provider rejects invalid dates", () => {
  assert.throws(() => calculateGeocentricTropicalLongitude("sun", new Date(Number.NaN)), TypeError);
  assert.throws(() => calculateGeocentricTropicalLongitude("sun", null as never), TypeError);
});


test("astronomical provider rejects unsupported runtime body identifiers", () => {
  assert.throws(() => calculateGeocentricTropicalLongitude("pluto" as never, instant), TypeError);
});


test("astronomical provider remains close to the J2000 solar longitude reference", () => {
  const result = calculateGeocentricTropicalLongitude("sun", instant);
  // Approximate apparent geocentric tropical solar longitude at J2000. This
  // broad independent reference catches gross frame/sign/time regressions.
  assert.ok(result.longitudeDegrees > 280.3 && result.longitudeDegrees < 280.5);
});
