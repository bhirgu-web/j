import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolConfig } from "pg";

const DEFAULT_POOL_MAX = 5;
const DEFAULT_CONNECTION_TIMEOUT_MS = 5000;
const DEFAULT_IDLE_TIMEOUT_MS = 30000;
const DEFAULT_QUERY_TIMEOUT_MS = 5000;

function positiveInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  if (!/^\\d+$/.test(raw)) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}.`);
  }

  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}.`);
  }
  return value;
}

/** Build validated PostgreSQL pool options; returns null when DATABASE_URL is absent. */
export function createDatabasePoolConfig(
  env: NodeJS.ProcessEnv = process.env,
): PoolConfig | null {
  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) return null;

  return {
    connectionString,
    max: positiveInteger(env, "DB_POOL_MAX", DEFAULT_POOL_MAX, 1, 20),
    connectionTimeoutMillis: positiveInteger(
      env,
      "DB_CONNECTION_TIMEOUT_MS",
      DEFAULT_CONNECTION_TIMEOUT_MS,
      1000,
      30000,
    ),
    idleTimeoutMillis: positiveInteger(
      env,
      "DB_IDLE_TIMEOUT_MS",
      DEFAULT_IDLE_TIMEOUT_MS,
      1000,
      300000,
    ),
    query_timeout: positiveInteger(
      env,
      "DB_QUERY_TIMEOUT_MS",
      DEFAULT_QUERY_TIMEOUT_MS,
      1000,
      30000,
    ),
    keepAlive: true,
    ssl: env.DATABASE_SSL === "false" ? false : undefined,
  };
}

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool | null;

  constructor() {
    const config = createDatabasePoolConfig();
    this.pool = config ? new Pool(config) : null;
    this.pool?.on("error", () => {
      // Never log the raw driver error: it may contain connection details.
      console.error("Unexpected error from an idle PostgreSQL client.");
    });
  }

  get configured(): boolean {
    return this.pool !== null;
  }

  async checkConnection(): Promise<boolean> {
    if (!this.pool) return false;
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    await this.pool?.end();
  }
}
