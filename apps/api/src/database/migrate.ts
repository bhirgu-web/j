import "reflect-metadata";
import { join } from "node:path";
import { Pool } from "pg";
import { runMigrations } from "./migration-runner";

async function migrate() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run database migrations.");
  }

  const pool = new Pool({ connectionString, max: 1 });
  const directory = join(__dirname, "../../database/migrations");
  await runMigrations(pool, directory);
}

migrate().catch((error: unknown) => {
  console.error("Database migration failed:", error);
  process.exitCode = 1;
});
