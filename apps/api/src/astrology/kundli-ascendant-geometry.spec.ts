import { strict as assert } from "node:assert";
import { test } from "node:test";
import * as Astronomy from "astronomy-engine";
import { calculateTropicalAscendant } from "./kundli-calculation";

function radians(degrees: number): number {
  return degrees * Math.PI / 180;
}

function normalizeSignedRadians(value: number): number {
  return ((value + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
}

test("tropical ascendant lies on the local horizon and selects the eastern rising intersection", () => {
  const fixtures = [
    { utc: "1990-05-20T09:05:00.000Z", latitude: 26.9124, longitude: 75.7873 },
    { utc: "2000-01-01T12:00:00.000Z", latitude: 0, longitude: 0 },
    { utc: "2024-04-08T18:00:00.000Z", latitude: -33.8688, longitude: 151.2093 },
    { utc: "2024-06-21T06:00:00.000Z", latitude: 51.5072, longitude: -0.1276 },
    { utc: "2024-12-21T12:00:00.000Z", latitude: -23.5505, longitude: -46.6333 },
  ];

  for (const fixture of fixtures) {
    const instant = new Date(fixture.utc);
    const longitude = calculateTropicalAscendant(instant, fixture.latitude, fixture.longitude);
    const lambda = radians(longitude);
    const phi = radians(fixture.latitude);
    const gastDegrees = Astronomy.SiderealTime(instant) * 15;
    const localSiderealRadians = radians(gastDegrees + fixture.longitude);
    const obliquity = radians(Astronomy.e_tilt(Astronomy.MakeTime(instant)).tobl);

    // Convert the returned ecliptic point to equatorial right ascension/declination.
    const rightAscension = Math.atan2(Math.sin(lambda) * Math.cos(obliquity), Math.cos(lambda));
    const declination = Math.asin(Math.sin(lambda) * Math.sin(obliquity));
    const hourAngle = normalizeSignedRadians(localSiderealRadians - rightAscension);

    // A point on the horizon has altitude zero; its rising intersection has negative hour angle.
    const sinAltitude =
      Math.sin(phi) * Math.sin(declination) +
      Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle);

    assert.ok(Math.abs(sinAltitude) < 1e-10, `horizon residual for ${fixture.utc}: ${sinAltitude}`);
    assert.ok(hourAngle < 0, `expected eastern/rising intersection for ${fixture.utc}`);
  }
});
