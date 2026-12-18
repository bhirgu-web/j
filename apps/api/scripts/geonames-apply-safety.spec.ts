import { strict as assert } from "node:assert";
import { test } from "node:test";
import { assertGeoNamesApplySafety } from "./geonames-apply-safety";

test("rejects apply when DATABASE_URL is absent", () => {
  assert.throws(() => assertGeoNamesApplySafety({ environment: "staging", expectedStagingDatabaseUrl: "postgres://redacted", confirmedStaging: true }), /DATABASE_URL is required/);
});

test("rejects apply for production", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", expectedStagingDatabaseUrl: "postgres://redacted", environment: "production", confirmedStaging: true }), /staging-only/);
});

test("rejects apply when environment marker is absent", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", expectedStagingDatabaseUrl: "postgres://redacted", confirmedStaging: true }), /staging-only/);
});

test("rejects apply without explicit staging confirmation", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", expectedStagingDatabaseUrl: "postgres://redacted", environment: "staging", confirmedStaging: false }), /confirm-staging/);
});

test("allows apply only with database URL, staging marker and explicit confirmation", () => {
  assert.doesNotThrow(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", expectedStagingDatabaseUrl: "postgres://redacted", environment: "staging", confirmedStaging: true }));
});

test("rejects a DATABASE_URL that differs from the staging allowlist URL", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://production", expectedStagingDatabaseUrl: "postgres://staging", environment: "staging", confirmedStaging: true }), /exactly match/);
});

test("rejects apply when the staging database URL allowlist is not configured", () => {
  assert.throws(() => assertGeoNamesApplySafety({ databaseUrl: "postgres://redacted", environment: "staging", confirmedStaging: true }), /exactly match/);
});


test("rejects a connected database whose name or user is not the approved staging identity", async () => {
  const { assertGeoNamesStagingDatabaseIdentity } = await import("./geonames-apply-safety");
  const pool = {
    connect: async () => ({
      query: async () => ({ rows: [{ database_name: "production", database_user: "prod_user" }] }),
      release: () => undefined,
    }),
  };
  await assert.rejects(
    () => assertGeoNamesStagingDatabaseIdentity(pool),
    /does not match the approved Render staging database/,
  );
});

test("accepts only the exact connected Render staging database identity", async () => {
  const { assertGeoNamesStagingDatabaseIdentity, APPROVED_STAGING_DATABASE_IDENTITY } = await import("./geonames-apply-safety");
  const pool = {
    connect: async () => ({
      query: async () => ({
        rows: [{
          database_name: APPROVED_STAGING_DATABASE_IDENTITY.databaseName,
          database_user: APPROVED_STAGING_DATABASE_IDENTITY.databaseUser,
        }],
      }),
      release: () => undefined,
    }),
  };
  await assert.doesNotReject(() => assertGeoNamesStagingDatabaseIdentity(pool));
});
