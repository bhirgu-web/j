import test from "node:test";
import assert from "node:assert/strict";
import { inspectRajasthanLgdVillages } from "./preflight-rajasthan-lgd-villages";

const row = (overrides: Record<string, string> = {}) => ({
  village_code: "1001", village_name: "Example", subdistrict_code: "201",
  subdistrict_name: "Tehsil", district_code: "301", district_name: "District",
  state_code: "8", state_name: "Rajasthan", village_status: "Inhabitant",
  village_name_local: "", ...overrides,
});

test("reports Rajasthan village coverage without creating calculation candidates", () => {
  const result = inspectRajasthanLgdVillages([row(), row({
    village_code: "1002", village_name_local: "स्थानीय नाम",
  })]);
  assert.equal(result.rows, 2);
  assert.equal(result.inhabitedRows, 2);
  assert.equal(result.uniqueVillageCodes, 2);
  assert.equal(result.districts, 1);
  assert.equal(result.subdistricts, 1);
  assert.deepEqual(result.states, [{ code: "8", name: "Rajasthan" }]);
  assert.equal(result.statusCounts.Inhabitant, 2);
  assert.equal(result.missingOptionalLocalNames, 1);
});

test("rejects non-inhabited rows from the inhabited builder input", () => {
  assert.throws(() => inspectRajasthanLgdVillages([row({ village_status: "Uninhabited" })]), /only Inhabitant villages/);
});

test("rejects non-Rajasthan rows and duplicate village identities", () => {
  assert.throws(() => inspectRajasthanLgdVillages([row({ state_code: "9" })]), /expected Rajasthan/);
  assert.throws(() => inspectRajasthanLgdVillages([row(), row()]), /duplicate village_code/);
});

test("rejects conflicting district and subdistrict parent mappings", () => {
  assert.throws(() => inspectRajasthanLgdVillages([
    row(), row({ village_code: "1002", district_name: "Different District" }),
  ]), /conflicting district hierarchy/);
  assert.throws(() => inspectRajasthanLgdVillages([
    row(), row({ village_code: "1002", subdistrict_name: "Other Tehsil" }),
  ]), /conflicting subdistrict hierarchy/);
});

test("rejects malformed non-numeric LGD identity codes", () => {\n  assert.throws(() => inspectRajasthanLgdVillages([row({ village_code: "V-1001" })]), /village_code must contain only digits/);\n  assert.throws(() => inspectRajasthanLgdVillages([row({ subdistrict_code: "T-201" })]), /subdistrict_code must contain only digits/);\n  assert.throws(() => inspectRajasthanLgdVillages([row({ district_code: "D-301" })]), /district_code must contain only digits/);\n});\n\ntest("rejects missing required LGD fields", () => {
  assert.throws(() => inspectRajasthanLgdVillages([row({ village_status: "" })]), /village_status/);
});
