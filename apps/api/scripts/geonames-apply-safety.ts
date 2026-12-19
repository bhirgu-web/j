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


/**
 * The approved Render staging database identity. These non-secret identifiers
 * are intentionally pinned in code so matching two misconfigured URL variables
 * cannot authorize writes to an arbitrary database.
 */
export const APPROVED_STAGING_DATABASE_IDENTITY = {
  databaseName: "kpfj_staging",
  // Render metadata's owner login and the live read-only query role are
  // distinct in this service. Both are explicitly observed staging roles.
  databaseUsers: ["kpfj_staging_user", "kpfjstagingdbqxli_9wlo_user"],
} as const;

type IdentityPool = {
  connect: () => Promise<{
    query: (sql: string) => Promise<{ rows: Array<{ database_name: string; database_user: string }> }>;
    release: () => void;
  }>;
};

export async function assertGeoNamesStagingDatabaseIdentity(pool: IdentityPool): Promise<void> {
  const client = await pool.connect();
  try {
    const result = await client.query(
      "SELECT current_database() AS database_name, current_user AS database_user",
    );
    const actual = result.rows[0];
    if (!actual ||
      actual.database_name !== APPROVED_STAGING_DATABASE_IDENTITY.databaseName ||
      !APPROVED_STAGING_DATABASE_IDENTITY.databaseUsers.includes(actual.database_user)) {
      throw new Error(
        "GeoNames apply refused: connected PostgreSQL database identity does not match the approved Render staging database.",
      );
    }
  } finally {
    client.release();
  }
}
