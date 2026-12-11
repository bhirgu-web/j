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
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, subdistrictName: undefined }), /Tehsil\/sub-district/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, districtName: "" }), /District name/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, stateProvinceName: null }), /State\/province/);
});

test("rejects invalid coordinates, country codes and timezones", () => {
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, latitude: 91 }), /Latitude/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, countryCode: "IND" }), /ISO 3166/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, timeZone: "Jaipur/Local" }), /IANA timezone/);
});

test("requires a provider ID and explicit administrative hierarchy", () => {
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, sourcePlaceId: "" }), /Source place ID/);
  assert.throws(() => validateResolvedBirthLocation({ ...jaipurVillage, administrativeHierarchy: [] }), /administrative hierarchy/);
});

test("normalizes repeated whitespace in every displayed location component", () => {
  const place = validateResolvedBirthLocation({
    ...jaipurVillage,
    localityName: "  Jaipur   Rural ",
    subdistrictName: " Sanganer   ",
  });
  assert.equal(place.localityName, "Jaipur Rural");
  assert.equal(place.subdistrictName, "Sanganer");
  assert.equal(place.displayLabel, "Jaipur Rural, Sanganer, Jaipur, Rajasthan, India");
});
