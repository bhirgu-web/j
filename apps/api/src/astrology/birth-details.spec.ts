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
});

test("rejects pending or missing location verification", () => {
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", resolvedLocation: place, locationVerificationStatus: "pending" }), /must be verified/);
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", resolvedLocation: place }), /must be verified/);
});

test("rejects a bare place name and incomplete hierarchy", () => {
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", resolvedLocation: { localityName: "Jaipur" }, locationVerificationStatus: "verified" }), /Tehsil\/sub-district/);
  assert.throws(() => validateBirthDetails({ localDate: "1990-05-20", localTime: "14:35", locationVerificationStatus: "verified" }), /full administrative hierarchy/);
});
