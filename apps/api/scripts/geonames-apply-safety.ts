export function assertGeoNamesApplySafety(input: {
  databaseUrl?: string;
  expectedStagingDatabaseUrl?: string;
  environment?: string;
  confirmedStaging: boolean;
}): void {
  if (!input.databaseUrl) throw new Error("DATABASE_URL is required with --apply.");
  if (input.environment !== "staging") {
    throw new Error("--apply is staging-only: set KARMA_PHAL_ENV=staging in the approved staging runtime. Production and unmarked environments are rejected.");
  }
  if (!input.expectedStagingDatabaseUrl || input.databaseUrl !== input.expectedStagingDatabaseUrl) {
    throw new Error("--apply requires DATABASE_URL to exactly match the separately configured KARMA_PHAL_STAGING_DATABASE_URL allowlist value.");
  }
  if (!input.confirmedStaging) {
    throw new Error("--apply requires the explicit --confirm-staging acknowledgement.");
  }
}
