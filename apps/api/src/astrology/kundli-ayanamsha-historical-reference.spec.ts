import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";

function dms(degrees: number, minutes: number, seconds: number): number {
  return degrees + minutes / 60 + seconds / 3600;
}

function angularErrorArcseconds(actualDegrees: number, expectedDegrees: number): number {
  return Math.abs(actualDegrees - expectedDegrees) * 3600;
}

test("mean Lahiri linear model agrees with historical Swiss Ephemeris Appendix E references", () => {
  // Swiss Ephemeris General Documentation, Appendix E, swetest -nonut output:
  // 1 Jan 1989: 23°42'12.3717"; 1 Jan 1990: 23°43'02.6259".
  // These historical points extend the separately tested J2000/2019/2020 anchors.
  const references = [
    { utc: "1989-01-01T00:00:00.000Z", expected: dms(23, 42, 12.3717) },
    { utc: "1990-01-01T00:00:00.000Z", expected: dms(23, 43, 2.6259) },
  ];

  for (const reference of references) {
    const actual = calculateLinearizedLahiriAyanamsha(new Date(reference.utc));
    const errorArcseconds = angularErrorArcseconds(actual, reference.expected);
    assert.ok(
      errorArcseconds < 0.1,
      `historical mean Lahiri reference mismatch for ${reference.utc}: ${errorArcseconds} arcseconds`,
    );
  }
});
