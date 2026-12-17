import assert from "node:assert/strict";
import test from "node:test";
import * as Astronomy from "astronomy-engine";
import {
  calculateGeocentricTropicalLongitude,
  type EphemerisBody,
} from "./astronomy-engine.provider.js";
import { calculateTropicalAscendant } from "./kundli-calculation.js";

// Diagnostic only. This deliberately does not alter the production/research
// Kundli pipeline. It projects true ecliptic-of-date vectors into the J2000
// mean ecliptic and subtracts the J2000 mean Lahiri anchor.
//
// IMPORTANT: this is NOT coordinate-equivalent to Swiss SIDM_LAHIRI's
// traditional date-ecliptic method, nor to Swiss's Lahiri fixed-reference
// ecliptic option (whose reference epoch is 1956, not J2000). The comparisons
// below are exploratory residuals against standard Swiss Lahiri fixtures;
// they cannot validate or authorize a production sidereal implementation.
const J2000_MEAN_LAHIRI_AYANAMSHA_ANCHOR =
  23 + 51 / 60 + 25.5324 / 3600;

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

const bodies = [
  "sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn",
] as const satisfies readonly EphemerisBody[];

function normalize(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function angularDifference(actual: number, expected: number): number {
  return Math.abs(((actual - expected + 540) % 360) - 180);
}

function trueEclipticOfDateToJ2000MeanEcliptic(
  longitude: number,
  latitude: number,
  instant: Date,
): number {
  const ectVector = Astronomy.VectorFromSphere(
    { lon: longitude, lat: latitude, dist: 1 },
    instant,
  );
  const eqjVector = Astronomy.RotateVector(
    Astronomy.Rotation_ECT_EQJ(instant),
    ectVector,
  );
  const eclVector = Astronomy.RotateVector(
    Astronomy.Rotation_EQJ_ECL(),
    eqjVector,
  );
  return normalize(Astronomy.SphereFromVector(eclVector).lon);
}

test("diagnostic: compare J2000 fixed-ecliptic projection with Swiss standard Lahiri fixtures", () => {
  const report = fixtures.map((fixture) => {
    const instant = new Date(fixture.utc);
    const tropicalAscendant = calculateTropicalAscendant(
      instant,
      fixture.latitude,
      fixture.longitude,
    );
    const transformedLagna = normalize(
      trueEclipticOfDateToJ2000MeanEcliptic(
        tropicalAscendant,
        0,
        instant,
      ) - J2000_MEAN_LAHIRI_AYANAMSHA_ANCHOR,
    );

    const rows: Record<string, {
      tropical: number;
      transformedSidereal: number;
      expectedSwiss: number;
      errorArcseconds: number;
    }> = {
      lagna: {
        tropical: tropicalAscendant,
        transformedSidereal: transformedLagna,
        expectedSwiss: fixture.expected.lagna,
        errorArcseconds:
          angularDifference(transformedLagna, fixture.expected.lagna) * 3600,
      },
    };

    for (const body of bodies) {
      const tropical = calculateGeocentricTropicalLongitude(body, instant);
      const transformedSidereal = normalize(
        trueEclipticOfDateToJ2000MeanEcliptic(
          tropical.longitudeDegrees,
          tropical.latitudeDegrees,
          instant,
        ) - J2000_MEAN_LAHIRI_AYANAMSHA_ANCHOR,
      );
      const expectedSwiss = fixture.expected[body];
      rows[body] = {
        tropical: tropical.longitudeDegrees,
        transformedSidereal,
        expectedSwiss,
        errorArcseconds:
          angularDifference(transformedSidereal, expectedSwiss) * 3600,
      };
    }

    const errors = Object.values(rows).map((row) => row.errorArcseconds);
    return {
      utc: fixture.utc,
      rows: Object.fromEntries(
        Object.entries(rows).map(([body, row]) => [
          body,
          {
            ...row,
            errorArcseconds: Number(row.errorArcseconds.toFixed(4)),
          },
        ]),
      ),
      maxErrorArcseconds: Number(Math.max(...errors).toFixed(4)),
      rmsErrorArcseconds: Number(
        Math.sqrt(errors.reduce((sum, value) => sum + value * value, 0) / errors.length)
          .toFixed(4),
      ),
    };
  });

  for (const fixtureReport of report) {
    for (const row of Object.values(fixtureReport.rows)) {
      assert.ok(Number.isFinite(row.transformedSidereal));
      assert.ok(Number.isFinite(row.errorArcseconds));
    }
  }

  console.info(
    "Exploratory J2000 fixed-ecliptic vs Swiss Lahiri comparison (non-equivalent frames)",
    JSON.stringify(report, null, 2),
  );
});
