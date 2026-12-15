import assert from "node:assert/strict";
import test from "node:test";
import { parseJaipurGeoNamesCrosswalkCsv } from "./jaipur-geonames-crosswalk";
import { resolveJaipurGeoNamesCandidates, resolveJaipurGeoNamesCandidatesFromAsyncLines } from "./jaipur-geonames-resolver";
import type { LgdVillageRow } from "./lgd-village-csv";

const village: LgdVillageRow = {
  stateCode: "8", stateName: "Rajasthan", districtCode: "102", districtName: "Jaipur",
  subdistrictCode: "547", subdistrictName: "Amber", villageCode: "80387",
  villageName: "Achrol", villageNameLocal: null, villageStatus: "Inhabitant", villageVersion: "1",
};
const header = "geoname_id,village_code,reviewed_subdistrict_code,review_reference,reviewer_id,reviewed_at,locality_type,lgd_village_name,normalized_lgd_name,lgd_subdistrict_name,lgd_district_name,lgd_village_status";
const reviewed = "123456,80387,547,https://www.geonames.org/123456/,reviewer-1,2026-12-15T10:00:00Z,village,Achrol,achrol,Amber,Jaipur,Inhabitant";
const geo = (country = "IN", featureClass = "P", featureCode = "PPL") => [
  "123456", "Achrol", "Achrol", "Achrol,आच्रोल", "27.12", "75.95",
  featureClass, featureCode, country, "", "24", "547", "", "", "1200", "412", "405",
  "Asia/Kolkata", "2026-12-12",
].join("\t");

test("resolves exact reviewed IDs to candidates without making them calculation-ready", () => {
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed, [village]);
  const result = resolveJaipurGeoNamesCandidates(crosswalk, geo());
  assert.equal(result.reviewedMappings, 1);
  assert.equal(result.resolvedCandidates[0].nameEvidenceMatch, true);
  assert.equal(result.resolvedCandidates[0].latitude, 27.12);
  assert.equal(result.resolvedCandidates[0].geoNamesElevationMeters, 412);
  assert.equal(result.resolvedCandidates[0].geoNamesTimezone, "Asia/Kolkata");
  assert.equal(result.resolvedCandidates[0].lifecycle, "candidate_needs_independent_review");
  assert.equal(result.resolvedCandidates[0].calculationReady, false);
});

test("keeps transliteration/name mismatch as a visible manual-review flag", () => {
  const alternate = geo().replace("Achrol\tAchrol\tAchrol,आच्रोल", "Acharol\tAcharol\tअचरोळ");
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed, [village]);
  assert.equal(resolveJaipurGeoNamesCandidates(crosswalk, alternate).resolvedCandidates[0].nameEvidenceMatch, false);
});

test("rejects non-India and non-populated-place GeoNames records", () => {
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed, [village]);
  const wrongCountry = resolveJaipurGeoNamesCandidates(crosswalk, geo("NP"));
  assert.match(wrongCountry.rejectedMappings[0].reason, /not India/);
  assert.equal(wrongCountry.resolvedCandidates.length, 0);
  const wrongFeature = resolveJaipurGeoNamesCandidates(crosswalk, geo("IN", "A", "ADM4"));
  assert.match(wrongFeature.rejectedMappings[0].reason, /not a populated-place/);
  assert.equal(wrongFeature.resolvedCandidates.length, 0);
});

test("does not invent records for unresolved crosswalk rows", () => {
  const blank = " ,80387,547,,,,village,Achrol,achrol,Amber,Jaipur,Inhabitant";
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + blank, [village]);
  const result = resolveJaipurGeoNamesCandidates(crosswalk, "");
  assert.equal(result.unresolvedMappings, 1);
  assert.equal(result.resolvedCandidates.length, 0);
  assert.equal(result.rejectedMappings.length, 0);
});

test("reports missing source IDs as rejected mappings without fabricating coordinates", () => {
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed, [village]);
  const result = resolveJaipurGeoNamesCandidates(crosswalk, "");
  assert.equal(result.resolvedCandidates.length, 0);
  assert.match(result.rejectedMappings[0].reason, /not found/);
});

test("accepts a streaming iterable as the Jaipur GeoNames source", () => {
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed, [village]);
  function* source() { yield geo(); }
  const result = resolveJaipurGeoNamesCandidates(crosswalk, source());
  assert.equal(result.resolvedCandidates.length, 1);
  assert.equal(result.resolvedCandidates[0].geonameId, "123456");
});

test("resolves Jaipur candidate IDs from an async GeoNames stream", async () => {
  const crosswalk = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed, [village]);
  async function* source() { yield geo(); }
  const result = await resolveJaipurGeoNamesCandidatesFromAsyncLines(crosswalk, source());
  assert.equal(result.resolvedCandidates.length, 1);
  assert.equal(result.resolvedCandidates[0].geonameId, "123456");
});
