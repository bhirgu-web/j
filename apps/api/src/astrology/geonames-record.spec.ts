import assert from "node:assert/strict";
import test from "node:test";
import { parseGeoNamesRecord, resolveGeoNamesRecord, resolveGeoNamesRecords, resolveGeoNamesRecordsFromLines, resolveGeoNamesRecordsFromAsyncLines } from "./geonames-record";

const fields = [
  "123456", "Achrol", "Achrol", "Achrol,आच्रोल", "27.12", "75.95",
  "P", "PPL", "IN", "", "24", "547", "", "", "1200", "412", "405",
  "Asia/Kolkata", "2026-12-12",
];
const row = fields.join("\t");

test("parses GeoNames 19-column source record with source elevation and timezone", () => {
  const result = parseGeoNamesRecord(row);
  assert.equal(result.geonameId, "123456");
  assert.equal(result.countryCode, "IN");
  assert.equal(result.elevationMeters, 412);
  assert.equal(result.demMeters, 405);
  assert.equal(result.timezone, "Asia/Kolkata");
  assert.deepEqual(result.alternateNames, ["Achrol", "आच्रोल"]);
});

test("keeps absent elevation and timezone absent rather than inventing values", () => {
  const missing = [...fields];
  missing[15] = "";
  missing[17] = "";
  const result = parseGeoNamesRecord(missing.join("\t"));
  assert.equal(result.elevationMeters, null);
  assert.equal(result.timezone, "");
});

test("rejects malformed column counts, coordinates, and feature metadata", () => {
  assert.throws(() => parseGeoNamesRecord(fields.slice(0, 18).join("\t")), /19 tab-separated/);
  const badCoordinates = [...fields]; badCoordinates[4] = "91";
  assert.throws(() => parseGeoNamesRecord(badCoordinates.join("\t")), /coordinates/);
  const badFeature = [...fields]; badFeature[7] = "not-valid";
  assert.throws(() => parseGeoNamesRecord(badFeature.join("\t")), /feature class\/code/);
});

test("resolves only an exact GeoNames ID and rejects duplicates or missing IDs", () => {
  assert.equal(resolveGeoNamesRecord(row + "\n", "123456").name, "Achrol");
  assert.throws(() => resolveGeoNamesRecord(row + "\n" + row, "123456"), /duplicate ID/);
  assert.throws(() => resolveGeoNamesRecord(row, "999999"), /was not found/);
});

test("accepts negative DEM elevations and rejects impossible modification dates", () => {
  const belowSeaLevel = [...fields]; belowSeaLevel[16] = "-12";
  assert.equal(parseGeoNamesRecord(belowSeaLevel.join("\t")).demMeters, -12);
  const impossibleDate = [...fields]; impossibleDate[18] = "2026-02-31";
  assert.throws(() => parseGeoNamesRecord(impossibleDate.join("\t")), /invalid modification date/);
});

test("resolves multiple requested GeoNames IDs in one indexed dataset pass", () => {
  const second = [...fields]; second[0] = "123457"; second[1] = "Another Place";
  const result = resolveGeoNamesRecords(row + "\n" + second.join("\t"), ["123456", "123457"]);
  assert.equal(result.size, 2);
  assert.equal(result.get("123457")?.name, "Another Place");
  assert.equal(resolveGeoNamesRecords(row, ["999999"]).size, 0);
  assert.throws(() => resolveGeoNamesRecords(row, ["123456", "123456"]), /must be unique/);
});

test("resolves requested GeoNames IDs from a streaming iterable with accurate line numbers", () => {
  function* lines() {
    yield "";
    yield "unrelated malformed row";
    yield row;
    const second = [...fields]; second[0] = "123457"; second[1] = "Another Place";
    yield second.join("\t");
  }
  const result = resolveGeoNamesRecordsFromLines(lines(), ["123456", "123457"]);
  assert.equal(result.size, 2);
  assert.equal(result.get("123457")?.name, "Another Place");
  assert.throws(() => resolveGeoNamesRecordsFromLines([row, row], ["123456"]), /duplicate ID/);
});

test("resolves requested GeoNames IDs from an async streaming iterable", async () => {
  async function* lines() {
    yield "";
    yield row;
  }
  const result = await resolveGeoNamesRecordsFromAsyncLines(lines(), ["123456"]);
  assert.equal(result.get("123456")?.name, "Achrol");
  await assert.rejects(() => resolveGeoNamesRecordsFromAsyncLines((async function* () { yield row; yield row; })(), ["123456"]), /duplicate ID/);
});

test("rejects timezone strings that look valid but are absent from the IANA database", () => {
  const invalidTimezone = [...fields]; invalidTimezone[17] = "Asia/NotARealCity";
  assert.throws(() => parseGeoNamesRecord(invalidTimezone.join("\t")), /not recognized by the runtime IANA/);
});
