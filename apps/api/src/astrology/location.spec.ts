import assert from "node:assert/strict";
import test from "node:test";
import { validateResolvedBirthLocation } from "./location";

const jaipurVillage = {
  localityName: "Jaipur", localityType: "village", subdistrictName: "Sanganer",
  districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
  countryCode: "IN", latitude: 26.82, longitude: 75.78, elevationMeters: 430,
  timeZone: "Asia/Kolkata", sourceProvider: "openstreetmap", sourcePlaceId: "node:12345",
  administrativeHierarchy: [
    { level: "locality", name: "Jaipur" }, { level: "subdistrict", name: "Sanganer" },
    { level: "district", name: "Jaipur" }, { level: "state", name: "Rajasthan" },
    { level: "country", name: "India", code: "IN" }
  ]
};

test("returns the full locality-to-country label, not just a same-named city", () => {
  const place = validateResolvedBirthLocation(jaipurVillage);
  assert.equal(place.displayLabel, "Jaipur, Sanganer, Jaipur, Rajasthan, India");
  assert.equal(place.localityType, "village");
  assert.equal(place.timeZone, "Asia/Kolkata");
});

test("rejects a bare place name without tehsil, district and state", () => {
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, subdistrictName: undefined }), /Indian birth locations require exactly one tehsil/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, districtName: "" }), /District name/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, stateProvinceName: null }), /State\/province/);
});

test("rejects missing elevation instead of silently assuming sea level", () => {
  const { elevationMeters: _ignored, ...withoutElevation } = jaipurVillage;
  assert.throws(() => validateResolvedBirthLocation(withoutElevation), /sourced elevation/);
});

test("rejects invalid coordinates, country codes and timezones", () => {
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, latitude: 91 }), /Latitude/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, countryCode: "IND" }), /ISO 3166/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, timeZone: "Jaipur\/Local" }), /IANA timezone/);
});

test("requires a provider ID and explicit administrative hierarchy", () => {
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, sourcePlaceId: "" }), /Source place ID/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, administrativeHierarchy: [] }), /selected location must include locality/);
});

test("rejects missing, duplicated or mismatched hierarchy levels", () => {
  assert.throws(() => validateResolvedBirthLocation({
    ...jaipurVillage,
    administrativeHierarchy: jaipurVillage.administrativeHierarchy.filter((item) => item.level !== "subdistrict"),
  }), /Indian birth locations require exactly one tehsil/);
  assert.throws(() => validateResolvedBirthLocation({
    ...jaipurVillage,
    administrativeHierarchy: jaipurVillage.administrativeHierarchy.map((item) =>
      item.level === "district" ? { ...item, name: "Ajmer" } : item),
  }), /district\/equivalent entry matching/);
  assert.throws(() => validateResolvedBirthLocation({
    ...jaipurVillage,
    administrativeHierarchy: [...jaipurVillage.administrativeHierarchy, { level: "district", name: "Jaipur" }],
  }), /exactly one district\/equivalent/);
});

test("rejects a country hierarchy code that conflicts with ISO country code", () => {
  assert.throws(() => validateResolvedBirthLocation({
    ...jaipurVillage,
    administrativeHierarchy: jaipurVillage.administrativeHierarchy.map((item) =>
      item.level === "country" ? { ...item, code: "US" } : item),
  }), /country code must match/);
});

test("normalizes repeated whitespace in every displayed location component", () => {
  const place = validateResolvedBirthLocation({
    ...jaipurVillage,
    localityName: "  Jaipur   Rural ",
    administrativeHierarchy: jaipurVillage.administrativeHierarchy.map((item) =>
      item.level === "locality" ? { ...item, name: " Jaipur Rural " } : item),
    subdistrictName: " Sanganer   ",
  });
  assert.equal(place.localityName, "Jaipur Rural");
  assert.equal(place.subdistrictName, "Sanganer");
  assert.equal(place.displayLabel, "Jaipur Rural, Sanganer, Jaipur, Rajasthan, India");
});


test("rejects manual coordinates from the named-place verification workflow", () => {
  assert.throws(() => validateResolvedBirthLocation({
    ...jaipurVillage,
    sourceProvider: "manual_verified",
    sourcePlaceId: "manual:jaipur-pin",
  }), /separate explicitly labelled workflow/);
});

test("supports international hierarchy without inventing a subdistrict", () => {
  const place = validateResolvedBirthLocation({
    localityName: "New York", localityType: "city",
    districtName: "New York", stateProvinceName: "New York",
    countryName: "United States", countryCode: "US",
    latitude: 40.7128, longitude: -74.006, elevationMeters: 10,
    timeZone: "America/New_York", sourceProvider: "openstreetmap", sourcePlaceId: "relation:nyc",
    administrativeHierarchy: [
      { level: "locality", name: "New York" },
      { level: "county", name: "New York" },
      { level: "state", name: "New York" },
      { level: "country", name: "United States", code: "US" },
    ],
  });
  assert.equal(place.subdistrictName, null);
  assert.equal(place.displayLabel, "New York, New York, New York, United States");
});

test("still requires tehsil/subdistrict for Indian locations", () => {
  assert.throws(() => validateResolvedBirthLocation({
    ...jaipurVillage,
    subdistrictName: undefined,
    administrativeHierarchy: jaipurVillage.administrativeHierarchy.filter((item) => item.level !== "subdistrict"),
  }), /Indian birth locations require exactly one tehsil/);
});

test("accepts GeoNames as a source provider while preserving full geographic validation", () => {
  const place = validateResolvedBirthLocation({
    localityName: "New York", localityType: "city",
    districtName: "New York", stateProvinceName: "New York",
    countryName: "United States", countryCode: "US",
    latitude: 40.7128, longitude: -74.006, elevationMeters: 10,
    timeZone: "America/New_York", sourceProvider: "geonames", sourcePlaceId: "geonames:5128581",
    administrativeHierarchy: [
      { level: "locality", name: "New York" },
      { level: "county", name: "New York" },
      { level: "state", name: "New York" },
      { level: "country", name: "United States", code: "US" },
    ],
  });
  assert.equal(place.sourceProvider, "geonames");
  assert.equal(place.displayLabel, "New York, New York, New York, United States");
});
