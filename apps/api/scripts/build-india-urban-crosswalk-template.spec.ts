import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildIndiaUrbanCrosswalkTemplate } from "./build-india-urban-crosswalk-template";

function geoRow(id: string, name: string, featureClass = "P", featureCode = "PPL", country = "IN") {
  const fields = [id, name, "", "", "26.9", "75.7", featureClass, featureCode, country, "", "24", " Jaipur ", "", "", "", "430", "420", "Asia/Kolkata", ""];
  return fields.join("\t");
}

test("urban crosswalk template lists India populated places and leaves every review decision blank", () => {
  const result = buildIndiaUrbanCrosswalkTemplate([
    geoRow("100", "Jaipur", "P", "PPLA"),
    geoRow("101", "Small Town", "P", "PPL"),
    geoRow("102", "Not a place", "A", "ADM2"),
    geoRow("103", "Foreign city", "P", "PPLC", "US"),
  ].join("\n"));
  assert.equal(result.rows, 2);
  const [header, ...rows] = result.csv.trimEnd().split("\n");
  assert.equal(header, "geoname_id,village_code,reviewed_subdistrict_code,review_reference,reviewer_id,reviewed_at,locality_type,geoname_name,feature_code,country_code,admin1_code,admin2_code");
  assert.match(rows[0], /^100,,,,,,,Jaipur,PPLA,IN,24,/);
  assert.match(rows[1], /^101,,,,,,,Small Town,PPL,IN,24,/);
});

test("urban crosswalk template rejects malformed and duplicate GeoNames records", () => {
  assert.throws(() => buildIndiaUrbanCrosswalkTemplate("only\tone\ttwo"), /expected 19/);
  const duplicate = geoRow("100", "Jaipur") + "\n" + geoRow("100", "Jaipur City");
  assert.throws(() => buildIndiaUrbanCrosswalkTemplate(duplicate), /duplicate place ID/);
});

test("urban crosswalk template refuses empty eligible datasets", () => {
  assert.throws(() => buildIndiaUrbanCrosswalkTemplate(geoRow("1", "Administrative area", "A", "ADM1")), /no eligible India populated-place rows/);
});
test("urban crosswalk template CSV-escapes names containing commas and quotes", () => {
  const result = buildIndiaUrbanCrosswalkTemplate(geoRow("104", 'Dadra, "New Town"', "P", "PPLA"));
  assert.equal(result.rows, 1);
  assert.match(result.csv, /104,,,,,,,"Dadra, ""New Town""",PPLA,IN,/);
});
