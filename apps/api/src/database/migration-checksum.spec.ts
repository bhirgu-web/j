import assert from "node:assert/strict";
import test from "node:test";
import {
  assertMigrationChecksum,
  calculateMigrationChecksum,
} from "./migration-checksum";

test("migration checksum is a stable SHA-256 hex digest", () => {
  assert.equal(
    calculateMigrationChecksum("SELECT 1;"),
    "17db4fd369edb9244b9f91d9aeed145c3d04ad8ba6e95d06247f07a63527d11a",
  );
});

test("unchanged applied migration checksum is accepted", () => {
  const checksum = calculateMigrationChecksum("SELECT 1;");
  assert.doesNotThrow(() => assertMigrationChecksum("0001_test.sql", checksum, checksum));
});

test("legacy migration without checksum is accepted for one-time baseline", () => {
  assert.doesNotThrow(() => assertMigrationChecksum("0001_test.sql", null, calculateMigrationChecksum("SELECT 1;")));
});

test("a non-null but empty stored checksum is rejected rather than treated as legacy", () => {
  assert.throws(
    () => assertMigrationChecksum("0001_test.sql", "", calculateMigrationChecksum("SELECT 1;")),
    /Migration drift detected for 0001_test\\.sql/,
  );
});

test("changed applied migration checksum is rejected", () => {
  const original = calculateMigrationChecksum("SELECT 1;");
  const changed = calculateMigrationChecksum("SELECT 2;");
  assert.throws(
    () => assertMigrationChecksum("0001_test.sql", original, changed),
    /Migration drift detected for 0001_test\.sql/,
  );
});
