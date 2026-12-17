import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buildIndiaUrbanCrosswalkTemplate, buildUrbanCrosswalkManifest } from "./build-india-urban-crosswalk-template";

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
test("urban crosswalk manifest records source checksum, release date and attribution", () => {
  const geoText = geoRow("105", "Ajmer", "P", "PPLA");
  const manifest = buildUrbanCrosswalkManifest({
    geoText,
    sourceUrl: "https://download.geonames.org/export/dump/IN.zip",
    releaseDate: "2026-12-01",
    generatedAt: "2026-12-17T10:00:00Z",
  });
  assert.equal(manifest.releaseDate, "2026-12-01");
  assert.equal(manifest.rows, 1);
  assert.equal(manifest.sha256, createHash("sha256").update(geoText, "utf8").digest("hex"));
  assert.notEqual(manifest.sha256, buildUrbanCrosswalkManifest({ geoText: geoText + "\\n", sourceUrl: "https://download.geonames.org/export/dump/IN.zip", releaseDate: "2026-12-01", generatedAt: "2026-12-17T10:00:00Z" }).sha256);
  assert.match(manifest.attribution, /CC BY 4.0/);
  assert.throws(() => buildUrbanCrosswalkManifest({ geoText, sourceUrl: "http://example.com/data", releaseDate: "2026-12-01" }), /HTTPS/);
  assert.throws(() => buildUrbanCrosswalkManifest({ geoText, sourceUrl: "https://example.com/data", releaseDate: "2026-02-30" }), /valid YYYY-MM-DD/);
  assert.throws(() => buildUrbanCrosswalkManifest({
    geoText, sourceUrl: "https://example.com/data", releaseDate: "2026-12-01", generatedAt: "2026-02-30T10:00:00Z",
  }), /valid ISO-8601 timestamp/);
  assert.throws(() => buildUrbanCrosswalkManifest({
    geoText, sourceUrl: "https://example.com/data", releaseDate: "2026-12-01", generatedAt: "2026-12-01T10:00:00+14:01",
  }), /valid ISO-8601 timestamp/);
});
