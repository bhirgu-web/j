import assert from "node:assert/strict";
import test from "node:test";
import { parseJaipurGeoNamesCrosswalkCsv } from "./jaipur-geonames-crosswalk";
import { LgdVillageRow } from "./lgd-village-csv";

const village: LgdVillageRow = {
  stateCode: "8", stateName: "Rajasthan", districtCode: "102", districtName: "Jaipur",
  subdistrictCode: "547", subdistrictName: "Amber", villageCode: "80387",
  villageName: "Achrol", villageNameLocal: null, villageStatus: "Inhabitant", villageVersion: "1",
};
const header = "geoname_id,village_code,reviewed_subdistrict_code,review_reference,reviewer_id,reviewed_at,locality_type,lgd_village_name,normalized_lgd_name,lgd_subdistrict_name,lgd_district_name,lgd_village_status";
const blank = " ,80387,547,,,,village,Achrol,achrol,Amber,Jaipur,Inhabitant";
const reviewed = "123456,80387,547,https://www.geonames.org/123456/,reviewer-1,2026-12-15T10:00:00Z,village,Achrol,achrol,Amber,Jaipur,Inhabitant";

test("keeps blank review worksheet rows unresolved and never promotes them", () => {
  const result = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + blank, [village]);
  assert.equal(result.totalRows, 1);
  assert.equal(result.reviewedRows.length, 0);
  assert.equal(result.unresolvedRows.length, 1);
  assert.equal(result.unresolvedRows[0].geonameId, null);
});

test("accepts a complete evidence-backed mapping as a reviewed crosswalk only", () => {
  const result = parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed, [village]);
  assert.equal(result.reviewedRows[0].geonameId, "123456");
  assert.equal(result.reviewedRows[0].reviewerId, "reviewer-1");
  assert.equal(result.reviewedRows[0].reviewedAt, "2026-12-15T10:00:00.000Z");
});

test("requires all review provenance fields together", () => {
  const partial = "123456,80387,547,,,,village,Achrol,achrol,Amber,Jaipur,Inhabitant";
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(header + "\n" + partial, [village]), /must include GeoNames ID/);
});

test("rejects a mismatched LGD hierarchy or stale worksheet name", () => {
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed.replace(",547,", ",999,"), [village]), /subdistrict code does not match/);
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed.replace(",Achrol,", ",Wrong Name,"), [village]), /names\/status do not match/);
});

test("rejects duplicate GeoNames identities and non-HTTPS evidence", () => {
  const second: LgdVillageRow = { ...village, villageCode: "80388", villageName: "Another Village" };
  const row2 = reviewed.replaceAll("80387", "80388").replaceAll("Achrol", "Another Village").replaceAll("achrol", "another village");
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed + "\n" + row2, [village, second]), /already mapped/);
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(header + "\n" + reviewed.replace("https://", "http://"), [village]), /credential-free HTTPS/);
});

test("requires full coverage of the inhabited LGD village set", () => {
  const second: LgdVillageRow = { ...village, villageCode: "80388", villageName: "Another Village" };
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(header + "\n" + blank, [village, second]), /missing 1 inhabited/);
});

test("rejects impossible calendar dates and timestamps without explicit offsets", () => {
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(
    header + "\n" + reviewed.replace("2026-12-15T10:00:00Z", "2026-02-31T10:00:00Z"), [village],
  ), /real ISO-8601 date-time/);
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(
    header + "\n" + reviewed.replace("2026-12-15T10:00:00Z", "2026-12-15T10:00:00"), [village],
  ), /real ISO-8601 date-time/);
  assert.throws(() => parseJaipurGeoNamesCrosswalkCsv(
    header + "\n" + reviewed.replace("2026-12-15T10:00:00Z", "2026-12-15T10:00:00+15:00"), [village],
  ), /real ISO-8601 date-time/);
});
