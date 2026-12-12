import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  findCalculationProfile,
  listCalculationProfiles,
  toCalculationProfile,
} from "./calculation-profile.registry";

test("registers versioned Kundli and distinct Panchang profiles as research-only", () => {
  const profiles = listCalculationProfiles();
  assert.ok(profiles.some((profile) => profile.domain === "kundli"));
  assert.ok(profiles.some((profile) => profile.domain === "panchang" && profile.panchangKind === "local_location"));
  assert.ok(profiles.some((profile) => profile.domain === "panchang" && profile.panchangKind === "rashtriya_central_station"));
  assert.ok(profiles.every((profile) => profile.releaseStatus === "research_only"));
});

test("does not conflate local-location and Rashtriya Panchang profile identities", () => {
  const local = listCalculationProfiles("panchang").find((profile) => profile.panchangKind === "local_location");
  const rashtriya = listCalculationProfiles("panchang").find((profile) => profile.panchangKind === "rashtriya_central_station");
  assert.ok(local);
  assert.ok(rashtriya);
  assert.notEqual(local.profileId, rashtriya.profileId);
  assert.notEqual(local.panchangKind, rashtriya.panchangKind);
});

test("resolves profiles only by domain, identifier and exact version", () => {
  const profile = findCalculationProfile("panchang", "panchang-local-location-research", "1.0.0");
  assert.ok(profile);
  assert.equal(findCalculationProfile("kundli", profile.profileId, "1.0.0"), undefined);
  assert.equal(findCalculationProfile("panchang", profile.profileId, "2.0.0"), undefined);
  assert.deepEqual(toCalculationProfile(profile), {
    domain: "panchang",
    profileId: "panchang-local-location-research",
    profileVersion: "1.0.0",
    releaseStatus: "research_only",
    panchangKind: "local_location",
  });
});
