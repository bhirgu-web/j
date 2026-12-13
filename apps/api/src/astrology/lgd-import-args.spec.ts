import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseLgdImportArguments } from "./lgd-import-args";

const villageUsage = "Usage: village-import <villages.csv> [--dry-run|--apply]";
const adminUsage = "Usage: admin-import <districts.csv> <subdistricts.csv> [--dry-run|--apply]";

test("defaults to dry-run and accepts one village source", () => {
  assert.deepEqual(parseLgdImportArguments(["villages.csv"], 1, villageUsage), { paths: ["villages.csv"], apply: false });
  assert.deepEqual(parseLgdImportArguments(["villages.csv", "--dry-run"], 1, villageUsage), { paths: ["villages.csv"], apply: false });
});

test("accepts explicit apply only when requested", () => {
  assert.deepEqual(parseLgdImportArguments(["districts.csv", "subdistricts.csv", "--apply"], 2, adminUsage), {
    paths: ["districts.csv", "subdistricts.csv"], apply: true,
  });
});

test("rejects missing or extra file paths", () => {
  assert.throws(() => parseLgdImportArguments([], 1, villageUsage), /Usage: village-import/);
  assert.throws(() => parseLgdImportArguments(["a.csv", "b.csv"], 1, villageUsage), /Usage: village-import/);
  assert.throws(() => parseLgdImportArguments(["districts.csv"], 2, adminUsage), /Usage: admin-import/);
});

test("rejects unknown, conflicting and duplicate flags", () => {
  assert.throws(() => parseLgdImportArguments(["a.csv", "--force"], 1, villageUsage), /Unknown option/);
  assert.throws(() => parseLgdImportArguments(["a.csv", "--apply", "--dry-run"], 1, villageUsage), /Choose either/);
  assert.throws(() => parseLgdImportArguments(["a.csv", "--apply", "--apply"], 1, villageUsage), /Duplicate options/);
});
