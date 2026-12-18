import test from "node:test";
import assert from "node:assert/strict";
import { inspectGeoNamesIndiaExtract, validateGeoNamesSourceMetadata } from "./preflight-geonames-india";

const line = (overrides: Record<number, string> = {}) => {
  const fields = ["12345", "Example", "Example", "", "26.9", "75.8", "P", "PPL", "IN", "", "24", "001", "", "", "1000", "430", "", "Asia/Kolkata", "2026-01-01"];
  for (const [index, value] of Object.entries(overrides)) fields[Number(index)] = value;
  return fields.join("\t");
};

test("validates HTTPS source URL and real calendar release date", () => {
  assert.doesNotThrow(() => validateGeoNamesSourceMetadata("https://download.geonames.org/export/dump/IN.zip", "2026-12-17"));
  assert.throws(() => validateGeoNamesSourceMetadata("http://download.geonames.org/export/dump/IN.zip", "2026-12-17"), /HTTPS/);
  assert.throws(() => validateGeoNamesSourceMetadata("https://download.geonames.org/export/dump/IN.zip", "2026-02-30"), /YYYY-MM-DD/);
  assert.throws(() => validateGeoNamesSourceMetadata("https://download.geonames.org/export/dump/IN.zip", "2026/12/17"), /YYYY-MM-DD/);
});

test("summarizes India populated places and source-field coverage", () => {
  const result = inspectGeoNamesIndiaExtract([line(), line({ 0: "12346", 1: "No Elevation", 15: "", 17: "" })].join("\n"));
  assert.equal(result.rows, 2);
  assert.equal(result.uniqueIds, 2);
  assert.deepEqual(result.countryCodes, { IN: 2 });
  assert.equal(result.populatedPlaces, 2);
  assert.equal(result.populatedPlacesWithCoordinates, 2);
  assert.equal(result.populatedPlacesWithElevation, 1);
  assert.equal(result.populatedPlacesWithDem, 0);
  assert.equal(result.populatedPlacesWithElevationOrDem, 1);
  assert.equal(result.populatedPlacesWithTimezone, 1);
  assert.equal(result.populatedPlacesReadyForCandidateReview, 1);
  assert.equal(result.missingElevation, 1);
  assert.equal(result.missingElevationAndDem, 1);
  assert.equal(result.missingTimezone, 1);
});

test("counts DEM as sourced elevation coverage when explicit elevation is blank", () => {
  const result = inspectGeoNamesIndiaExtract(line({ 15: "", 16: "420" }));
  assert.equal(result.populatedPlacesWithElevation, 0);
  assert.equal(result.populatedPlacesWithDem, 1);
  assert.equal(result.populatedPlacesWithElevationOrDem, 1);
  assert.equal(result.populatedPlacesReadyForCandidateReview, 1);
});

test("excludes non-populated-place features from candidate field coverage", () => {
  const result = inspectGeoNamesIndiaExtract(line({ 0: "12346", 6: "A", 7: "ADM2", 4: "", 5: "", 15: "", 17: "" }));
  assert.equal(result.populatedPlaces, 0);
  assert.equal(result.populatedPlacesReadyForCandidateReview, 0);
});

test("rejects malformed row widths, nonnumeric IDs, duplicate IDs and non-India rows", () => {
  assert.throws(() => inspectGeoNamesIndiaExtract("12345\tExample"), /expected 19/);
  assert.throws(() => inspectGeoNamesIndiaExtract(line({ 0: "bad-id" })), /numeric place ID/);
  assert.throws(() => inspectGeoNamesIndiaExtract([line(), line()].join("\n")), /duplicate place ID/);
  assert.throws(() => inspectGeoNamesIndiaExtract(line({ 8: "NP" })), /expected IN/);
});

test("accepts valid multi-segment IANA timezone names", () => {
  const result = inspectGeoNamesIndiaExtract(line({ 17: "America/Argentina/Buenos_Aires" }));
  assert.equal(result.populatedPlacesWithTimezone, 1);
  assert.equal(result.invalidTimezone, 0);
});

test("reports invalid coordinates, elevation and timezone without coercing blanks", () => {
  const result = inspectGeoNamesIndiaExtract(line({ 4: "91", 5: "75.8", 15: "99999", 17: "Mars/Olympus" }));
  assert.equal(result.invalidCoordinates, 1);
  assert.equal(result.invalidElevation, 1);
  assert.equal(result.invalidTimezone, 1);
  assert.equal(result.populatedPlacesReadyForCandidateReview, 0);
});
