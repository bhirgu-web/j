import { strict as assert } from "node:assert";
import { test } from "node:test";
import { validateBirthDetails } from "./birth-details";

const place = {
  localityName: "Jaipur", localityType: "city", subdistrictName: "Sanganer",
  districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
  countryCode: "IN", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430,
  timeZone: "Asia/Kolkata", sourceProvider: "openstreetmap", sourcePlaceId: "relation:jaipur",
  administrativeHierarchy: [
    { level: "locality", name: "Jaipur" }, { level: "subdistrict", name: "Sanganer" },
    { level: "district", name: "Jaipur" }, { level: "state", name: "Rajasthan" },
    { level: "country", name: "India", code: "IN" }
  ]
} as const;

test("resolves UTC from a verified, complete selected place", () => {
  const result = validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", resolvedLocation: place, locationVerificationStatus: "verified" });
  assert.equal(result.utcInstant, "1990-05-20T09:05:00.000Z");
  assert.equal(result.place.displayLabel, "Jaipur, Sanganer, Jaipur, Rajasthan, India");
  assert.equal(result.place.sourcePlaceId, "relation:jaipur");
  assert.equal(result.runtimeVersions.node, process.versions.node ?? null);
  assert.equal(result.runtimeVersions.icu, process.versions.icu ?? null);
  assert.equal(result.runtimeVersions.timeZoneDatabase, process.versions.tz ?? null);
});

test("rejects pending or missing location verification", () => {
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", resolvedLocation: place, locationVerificationStatus: "pending" }), /must be verified/);
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", resolvedLocation: place }), /must be verified/);
});

test("rejects a bare place name and incomplete hierarchy", () => {
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", resolvedLocation: { localityName: "Jaipur" }, locationVerificationStatus: "verified" }), /District name is required/);
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", locationVerificationStatus: "verified" }), /full administrative hierarchy/);
});


test("verified local birth details integrate timezone resolution with the Kundli UTC input contract", async () => {
  const { calculateKundliResearchPreview } = await import("./kundli-calculation");
  const birth = validateBirthDetails({
    localDate: "1990-05-20",
    localTime: "14:35",
    resolvedLocation: place,
    locationVerificationStatus: "verified",
  });
  const preview = calculateKundliResearchPreview({
    utcInstant: birth.utcInstant,
    latitude: birth.place.latitude,
    longitude: birth.place.longitude,
  });
  assert.equal(preview.utcInstant, "1990-05-20T09:05:00.000Z");
  assert.equal(preview.coordinates.latitude, 26.9124);
  assert.equal(preview.coordinates.longitude, 75.7873);
  assert.equal(preview.releaseStatus, "research_only");
  assert.deepEqual(preview.runtimeVersions, birth.runtimeVersions);
  assert.ok(Number.isFinite(preview.ascendant.longitudeDegrees));
  assert.equal(preview.planets.length, 9);
});

test("birth details reject DST ambiguity before the calculation engine is called", () => {
  const dstPlace = {
    ...place,
    localityName: "New York",
    subdistrictName: "Manhattan",
    districtName: "New York",
    stateProvinceName: "New York",
    countryName: "United States",
    countryCode: "US",
    latitude: 40.7128,
    longitude: -74.006,
    timeZone: "America/New_York",
    administrativeHierarchy: [
      { level: "locality", name: "New York" },
      { level: "subdistrict", name: "Manhattan" },
      { level: "district", name: "New York" },
      { level: "state", name: "New York" },
      { level: "country", name: "United States", code: "US" },
    ],
  } as const;
  assert.throws(
    () => validateBirthDetails({
      localDate: "2024-11-03",
      localTime: "01:30",
      resolvedLocation: dstPlace,
      locationVerificationStatus: "verified",
    }),
    /ambiguous/,
  );
});
