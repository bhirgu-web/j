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
  }
});

test("astronomical provider rejects invalid dates", () => {
  assert.throws(() => calculateGeocentricTropicalLongitude("sun", new Date(Number.NaN)), TypeError);
  assert.throws(() => calculateGeocentricTropicalLongitude("sun", null as never), TypeError);
});


test("astronomical provider rejects unsupported runtime body identifiers", () => {
  assert.throws(() => calculateGeocentricTropicalLongitude("pluto" as never, instant), TypeError);
});
