import { strict as assert } from "node:assert";
import { test } from "node:test";
import { assertGeoNamesApplySafety } from "./geonames-apply-safety";

test("rejects apply when DATABASE_URL is absent", () => {
  assert.throws(() => assertGeoNamesApplySafety({ environment: "staging", confirmedStaging: true }), /DATABASE_URL is required/);
});

test("rejects apply for production", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", environment: "production", confirmedStaging: true }), /staging-only/);
});

test("rejects apply when environment marker is absent", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", confirmedStaging: true }), /staging-only/);
});

test("rejects apply without explicit staging confirmation", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", environment: "staging", confirmedStaging: false }), /confirm-staging/);
});

test("allows apply only with database URL, staging marker and explicit confirmation", () => {
  assert.doesNotThrow(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", environment: "staging", confirmedStaging: true }));
});
