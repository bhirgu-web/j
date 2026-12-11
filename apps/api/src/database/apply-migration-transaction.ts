import type { PoolClient } from "pg";

/**
 * Apply one migration and its history/checksum record atomically.
 *
 * If SQL or history insertion fails, the transaction is rolled back. If the
 * connection disappears, PostgreSQL rolls back the open transaction when it
 * detects the disconnected session.
 */
export async function applyMigrationTransaction(
  client: PoolClient,
  name: string,
  sql: string,
  checksum: string,
): Promise<void> {
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query(
      "INSERT INTO schema_migrations (name, checksum_sha256) VALUES ($1, $2)",
      [name, checksum],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        `Migration ${name} failed and rollback also failed.`,
      );
    }
    throw error;
  }
}
