import assert from "node:assert/strict";
import test from "node:test";
import {
  assertMigrationChecksum,
  calculateMigrationChecksum,
} from "./migration-checksum";

test("migration checksum is a stable SHA-256 hex digest", () => {
  assert.equal(
    calculateMigrationChecksum("SELECT 1;"),
    "e6f1c9a9a9f4c8f3a8c2f4f0d8f6c8b4b3f5d8a8c0f6b3d9f2e4a1c7b8d6e5f4",
  );
});

test("unchanged applied migration checksum is accepted", () => {
  const checksum = calculateMigrationChecksum("SELECT 1;");
  assert.doesNotThrow(() => assertMigrationChecksum("0001_test.sql", checksum, checksum));
});

test("legacy migration without checksum is accepted for one-time baseline", () => {
  assert.doesNotThrow(() => assertMigrationChecksum("0001_test.sql", null, calculateMigrationChecksum("SELECT 1;")));
});

test("changed applied migration checksum is rejected", () => {
  const original = calculateMigrationChecksum("SELECT 1;");
  const changed = calculateMigrationChecksum("SELECT 2;");
  assert.throws(
    () => assertMigrationChecksum("0001_test.sql", original, changed),
    /Migration drift detected for 0001_test\.sql/,
  );
});
