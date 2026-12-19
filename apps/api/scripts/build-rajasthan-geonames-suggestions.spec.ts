import test from "node:test";
import assert from "node:assert/strict";
import { buildRajasthanGeoNamesSuggestions } from "./build-rajasthan-geonames-suggestions";

const lgd = (overrides: Record<string, string> = {}) => ({
  village_code: "1001", village_name: "Rampura", subdistrict_code: "201",
  subdistrict_name: "Tehsil A", district_code: "301", district_name: "District A",
  state_code: "8", state_name: "Rajasthan", village_status: "Inhabitant",
  ...overrides,
});

const geoRow = (id: string, name: string, ascii: string, alt = "", admin2 = "001") =>
  [id, name, ascii, alt, "26.9", "75.8", "P", "PPL", "IN", "", "24", admin2, "", "", "1000", "430", "", "Asia/Kolkata", "2026-12-17"].join("\t");

test("suggests only exact normalized GeoNames names and never fills an approved crosswalk", () => {
  const result = buildRajasthanGeoNamesSuggestions([lgd()], geoRow("12345", "Rampura", "Rampura"));
  const rows = result.csv.trimEnd().split("\n");
  assert.equal(result.summary.withOneCandidate, 1);
  assert.match(rows[1], /^one_exact_name_candidate_needs_review,12345,/);
  assert.match(rows[1], /1001,Rampura/);
  assert.doesNotMatch(result.csv, /reviewer_id|review_reference/);
});

test("returns every exact duplicate-name candidate as ambiguous, not a selected match", () => {
  const result = buildRajasthanGeoNamesSuggestions([lgd()], [
    geoRow("12345", "Rampura", "Rampura"),
    geoRow("67890", "Rampura", "Rampura", "", "002"),
  ].join("\n"));
  assert.equal(result.summary.withMultipleCandidates, 1);
  assert.match(result.csv, /multiple_exact_name_candidates_needs_review,12345/);
  assert.match(result.csv, /multiple_exact_name_candidates_needs_review,67890/);
});

test("uses normalized exact alternates but does not use fuzzy substring matching", () => {
  const exactAlternate = buildRajasthanGeoNamesSuggestions([lgd({ village_name: "Rampura" })], geoRow("12345", "Other", "Other", "Rampura,Rampura Khurd"));
  assert.equal(exactAlternate.summary.withOneCandidate, 1);
  assert.match(exactAlternate.csv, /alternateName/);
  const fuzzyOnly = buildRajasthanGeoNamesSuggestions([lgd({ village_name: "Rampur" })], geoRow("12345", "Rampura", "Rampura"));
  assert.equal(fuzzyOnly.summary.withoutCandidates, 1);
});

test("ignores non-India and non-populated-place features", () => {
  const outside = geoRow("12345", "Rampura", "Rampura").replace("\tIN\t", "\tPK\t");
  const nonPlace = geoRow("67890", "Rampura", "Rampura").replace("\tP\tPPL\t", "\tA\tADM2\t");
  const result = buildRajasthanGeoNamesSuggestions([lgd()], [outside, nonPlace].join("\n"));
  assert.equal(result.summary.withoutCandidates, 1);
});

test("rejects malformed rows and duplicate GeoNames IDs", () => {
  assert.throws(() => buildRajasthanGeoNamesSuggestions([lgd()], "bad\trow"), /expected 19/);
  const row = geoRow("12345", "Rampura", "Rampura");
  assert.throws(() => buildRajasthanGeoNamesSuggestions([lgd()], row + "\n" + row), /duplicate ID/);
});

test("quotes CSV fields containing commas and preserves their full value", () => {
  const result = buildRajasthanGeoNamesSuggestions(
    [lgd({ village_name: "Rampura, East" })],
    geoRow("12345", "Rampura, East", "Rampura East"),
  );
  assert.match(result.csv, /"Rampura, East"/);
  assert.doesNotMatch(result.csv, /\\$\\{value\\.replace/);
});
