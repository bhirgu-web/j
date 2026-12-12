import { randomBytes, scryptSync } from "node:crypto";
import { Pool } from "pg";

const REQUIRED_MIGRATIONS = [
  "001_identity_authentication.sql",
  "002_super_admin_role.sql",
  "004_admin_mfa_foundation.sql",
  "006_admin_mfa_runtime.sql",
];

type QueryResult<T> = { rows: T[]; rowCount: number | null };
export interface BootstrapClient {
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<QueryResult<T>>;
  release(): void;
}
export interface BootstrapPool {
  connect(): Promise<BootstrapClient>;
  end(): Promise<void>;
}
type BootstrapOptions = {
  env: Record<string, string | undefined>;
  poolFactory?: (connectionString: string) => BootstrapPool;
  write?: (message: string) => void;
};

function requiredEnv(env: Record<string, string | undefined>, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function passwordHash(password: string): string {
  if (password.length < 16 || password.length > 128) {
    throw new Error("Bootstrap password must be 16–128 characters.");
  }
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, 64, {
    N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$32768$8$1$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function runSuperAdminBootstrap({
  env,
  poolFactory = (connectionString) => new Pool({ connectionString, max: 1 }) as unknown as BootstrapPool,
  write = (message) => process.stdout.write(message),
}: BootstrapOptions): Promise<string> {
  if (requiredEnv(env, "KPF_CONFIRM_SUPER_ADMIN_BOOTSTRAP") !== "CREATE_FIRST_SUPER_ADMIN") {
    throw new Error("Explicit bootstrap confirmation is missing.");
  }
  const connectionString = requiredEnv(env, "DATABASE_URL");
  const expectedDatabaseName = requiredEnv(env, "KPF_EXPECTED_DATABASE_NAME");
  const expectedDatabaseHost = requiredEnv(env, "KPF_EXPECTED_DATABASE_HOST").toLowerCase();
  const connectionUrl = new URL(connectionString);
  if (connectionUrl.hostname.toLowerCase() !== expectedDatabaseHost) {
    throw new Error("DATABASE_URL host does not match KPF_EXPECTED_DATABASE_HOST.");
  }
  const email = requiredEnv(env, "KPF_BOOTSTRAP_ADMIN_EMAIL").toLowerCase();
  const displayName = requiredEnv(env, "KPF_BOOTSTRAP_ADMIN_DISPLAY_NAME");
  const password = requiredEnv(env, "KPF_BOOTSTRAP_ADMIN_PASSWORD");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("A valid administrator email address is required.");
  }
  if (displayName.length > 120) throw new Error("Display name must be at most 120 characters.");

  const hash = passwordHash(password);
  const pool = poolFactory(connectionString);
  let client: BootstrapClient | undefined;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["karma-phal-jyotish:first-super-admin"]);
    const databaseIdentity = await client.query<{ database_name: string }>(
      "SELECT current_database() AS database_name",
    );
    if (databaseIdentity.rows[0]?.database_name !== expectedDatabaseName) {
      throw new Error("Connected database name does not match KPF_EXPECTED_DATABASE_NAME.");
    }
    const existingSuperAdmin = await client.query(
      "SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id WHERE roles.code = 'super_admin' LIMIT 1",
    );
    if (existingSuperAdmin.rowCount) {
      throw new Error("A Super Admin already exists. First-admin bootstrap is permanently disabled for this database.");
    }
    const migrationRows = await client.query<{ name: string }>(
      "SELECT name FROM schema_migrations WHERE name = ANY($1::text[])", [REQUIRED_MIGRATIONS],
    );
    const applied = new Set(migrationRows.rows.map((row) => row.name));
    const missing = REQUIRED_MIGRATIONS.filter((name) => !applied.has(name));
    if (missing.length) throw new Error(`Required migrations are not applied: ${missing.join(", ")}`);

    const existing = await client.query("SELECT id FROM users WHERE lower(email) = $1 LIMIT 1", [email]);
    if (existing.rowCount) {
      throw new Error("An account with this email already exists. Bootstrap will not modify existing accounts.");
    }
    const roles = await client.query<{ code: string }>(
      "SELECT code FROM roles WHERE code IN ('admin', 'super_admin')",
    );
    const roleCodes = new Set(roles.rows.map((row) => row.code));
    if (!roleCodes.has("admin") || !roleCodes.has("super_admin")) {
      throw new Error("Required admin roles are missing. No account was created.");
    }
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, display_name, status)
       VALUES ($1, $2, $3, 'active') RETURNING id`,
      [email, hash, displayName],
    );
    const userId = inserted.rows[0]?.id;
    if (!userId) throw new Error("Administrator account creation failed.");
    const assignedRoles = await client.query(
      `INSERT INTO user_roles (user_id, role_id, assigned_by)
       SELECT $1, roles.id, $1 FROM roles WHERE roles.code IN ('admin', 'super_admin')`,
      [userId],
    );
    if (assignedRoles.rowCount !== 2) {
      throw new Error("Both admin and super_admin roles must be assigned. Bootstrap was rolled back.");
    }
    await client.query(
      `INSERT INTO audit_logs
         (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
       VALUES ($1, $1, 'security.super_admin.bootstrapped', 'user', $1,
               'security.super_admin.bootstrapped',
               jsonb_build_object('channel', 'out_of_band_cli', 'mfa_required', true))`,
      [userId],
    );
    await client.query("COMMIT");
    transactionStarted = false;
    write(`First Super Admin created: ${userId}\n`);
    write("Next: sign in, enroll an authenticator, confirm MFA, and store recovery codes offline.\n");
    return userId;
  } catch (error) {
    if (transactionStarted && client) await client.query("ROLLBACK");
    throw error;
  } finally {
    client?.release();
    await pool.end();
  }
}
