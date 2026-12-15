import test from "node:test";
import assert from "node:assert/strict";
import { parseLgdImportArguments } from "./lgd-import-args";

const usage = "Usage: importer <districts.csv> <subdistricts.csv> [--dry-run|--apply]";
const files = ["districts.csv", "subdistricts.csv"];

test("defaults to dry-run when no write flag is supplied", () => {
  assert.deepEqual(parseLgdImportArguments(files, 2, usage), { paths: files, apply: false });
});
test("requires explicit --apply to enable writes", () => {
  assert.deepEqual(parseLgdImportArguments([...files, "--apply"], 2, usage), { paths: files, apply: true });
});
test("accepts explicit --dry-run without enabling writes", () => {
  assert.deepEqual(parseLgdImportArguments([...files, "--dry-run"], 2, usage), { paths: files, apply: false });
});
test("rejects conflicting apply and dry-run flags", () => {
  assert.throws(() => parseLgdImportArguments([...files, "--apply", "--dry-run"], 2, usage), /Choose either/);
});
test("rejects duplicate flags", () => {
  assert.throws(() => parseLgdImportArguments([...files, "--apply", "--apply"], 2, usage), /Duplicate options/);
});
test("rejects unknown flags", () => {
  assert.throws(() => parseLgdImportArguments([...files, "--force"], 2, usage), /Unknown option/);
});
test("rejects missing or extra CSV paths", () => {
  assert.throws(() => parseLgdImportArguments(["districts.csv"], 2, usage), /Usage: importer/);
  assert.throws(() => parseLgdImportArguments([...files, "villages.csv"], 2, usage), /Usage: importer/);
});
