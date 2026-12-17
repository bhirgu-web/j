import test from "node:test";
import assert from "node:assert/strict";
import { buildRajasthanVillageCrosswalkTemplate } from "./build-rajasthan-village-crosswalk-template";

const row = (overrides: Record<string, string> = {}) => ({
  village_code: "1001", village_name: "Example, Village", subdistrict_code: "201",
  subdistrict_name: "Tehsil", district_code: "301", district_name: "District",
  state_code: "8", state_name: "Rajasthan", village_status: "Inhabitant",
  village_name_local: "", ...overrides,
});

test("creates one manual-review row per inhabited village and leaves proof fields blank", () => {
  const csv = buildRajasthanVillageCrosswalkTemplate([row(), row({ village_code: "1002", village_name: "Second" })]);
  const lines = csv.trimEnd().split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^geoname_id,village_code,reviewed_subdistrict_code,/);
  assert.match(lines[1], /^,"1001",,,,"",village,"Example, Village",/);
  assert.match(lines[2], /^,"1002",,,,"",village,/);
  assert.doesNotMatch(lines[1], /geonames\.org/);
});

test("rejects invalid LGD input instead of preparing a review template", () => {
  assert.throws(() => buildRajasthanVillageCrosswalkTemplate([row({ village_status: "Uninhabited" })]), /only Inhabitant villages/);
});
