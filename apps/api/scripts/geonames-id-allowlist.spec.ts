import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseGeoNamesIdAllowlist } from "./geonames-id-allowlist";

test("parses unique numeric IDs with LF line endings", () => {
  assert.deepEqual([...parseGeoNamesIdAllowlist("123\n456\n")], ["123", "456"]);
});

test("parses CRLF files and trims surrounding whitespace", () => {
  assert.deepEqual([...parseGeoNamesIdAllowlist(" 123 \r\n456\r\n")], ["123", "456"]);
});

test("rejects an empty or whitespace-only allowlist", () => {
  assert.throws(() => parseGeoNamesIdAllowlist(" \r\n\t\n"), /at least one numeric/);
});

test("rejects non-numeric IDs", () => {
  assert.throws(() => parseGeoNamesIdAllowlist("123\n12x\n"), /one numeric/);
});

test("rejects duplicate IDs rather than silently deduplicating", () => {
  assert.throws(() => parseGeoNamesIdAllowlist("123\n123\n"), /duplicate IDs/);
});
