import assert from "node:assert/strict";
import test from "node:test";
import { parseBirthLocationImportRows } from "./birth-location-import";

const validRow = {
  localityName: "Jaipur", localityType: "city", subdistrictName: "Jaipur",
  districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
  countryCode: "IN", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430,
  timeZone: "Asia/Kolkata", sourceProvider: "geonames", sourcePlaceId: "geonames:123456",
  sourceEvidenceUrl: "https://www.geonames.org/123456/", datasetVersion: "2026-12",
  datasetLicense: "CC BY 4.0",
  administrativeHierarchy: [
    { level: "locality", name: "Jaipur" },
    { level: "subdistrict", name: "Jaipur" },
    { level: "district", name: "Jaipur" },
    { level: "state", name: "Rajasthan" },
    { level: "country", name: "India", code: "IN" }
  ]
};

test("parses a sourced GeoNames record as a candidate without changing verification status", () => {
  const [row] = parseBirthLocationImportRows("# sourced dataset\n" + JSON.stringify(validRow));
  assert.equal(row.place.localityName, "Jaipur");
  assert.equal(row.place.sourceProvider, "geonames");
  assert.equal(row.datasetLicense, "CC BY 4.0");
  assert.equal(row.evidenceUrl, "https://www.geonames.org/123456/");
});

test("requires explicit sourced elevation rather than silently defaulting it", () => {
  const { elevationMeters: _ignored, ...withoutElevation } = validRow;
  assert.throws(() => parseBirthLocationImportRows(JSON.stringify(withoutElevation)), /sourced elevationMeters is required/);
});

test("requires GeoNames attribution and a dataset license for every provider", () => {
  assert.throws(() => parseBirthLocationImportRows(JSON.stringify({ ...validRow, datasetLicense: "public domain" })), /GeoNames attribution/);
  assert.throws(() => parseBirthLocationImportRows(JSON.stringify({ ...validRow, datasetLicense: "" })), /datasetLicense is required/);
});

test("rejects duplicate provider/source identities within one file", () => {
  assert.throws(() => parseBirthLocationImportRows([validRow, validRow].map((row) => JSON.stringify(row)).join("\n")), /duplicate source identity/);
});

test("requires a credential-free HTTPS evidence URL", () => {
  assert.throws(() => parseBirthLocationImportRows(JSON.stringify({ ...validRow, sourceEvidenceUrl: "http://example.org/place" })), /credential-free HTTPS/);
  assert.throws(() => parseBirthLocationImportRows(JSON.stringify({ ...validRow, sourceEvidenceUrl: "https://user:pass@example.org/place" })), /credential-free HTTPS/);
});

test("rejects malformed or empty datasets", () => {
  assert.throws(() => parseBirthLocationImportRows("{not-json}"), /invalid JSON/);
  assert.throws(() => parseBirthLocationImportRows("# empty dataset\n\n"), /No importable location rows/);
});
