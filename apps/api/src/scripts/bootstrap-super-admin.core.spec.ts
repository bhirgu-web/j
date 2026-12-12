import assert from "node:assert/strict";
import test from "node:test";
import {
  runSuperAdminBootstrap,
  type BootstrapClient,
  type BootstrapPool,
} from "./bootstrap-super-admin.core";

const validEnv = () => ({
  KPF_CONFIRM_SUPER_ADMIN_BOOTSTRAP: "CREATE_FIRST_SUPER_ADMIN",
  DATABASE_URL: "postgres://user:pass@db.example.test:5432/kpfj_staging",
  KPF_EXPECTED_DATABASE_NAME: "kpfj_staging",
  KPF_EXPECTED_DATABASE_HOST: "db.example.test",
  KPF_BOOTSTRAP_ADMIN_EMAIL: "ROOT@example.test",
  KPF_BOOTSTRAP_ADMIN_DISPLAY_NAME: "Root Admin",
  KPF_BOOTSTRAP_ADMIN_PASSWORD: "long-test-password-123",
});

function fakeDatabase(options: {
  databaseName?: string;
  existingSuperAdmin?: boolean;
  migrationsMissing?: boolean;
  existingEmail?: boolean;
  roles?: string[];
  failAudit?: boolean;
  assignedRoleCount?: number;
} = {}) {
  const statements: string[] = [];
  let released = false;
  let ended = false;
  const client: BootstrapClient = {
    async query<T>(sql: string): Promise<{ rows: T[]; rowCount: number | null }> {
      statements.push(sql.trim());
      if (sql.includes("current_database")) return { rows: [{ database_name: options.databaseName ?? "kpfj_staging" } as T], rowCount: 1 };
      if (sql.includes("roles.code = 'super_admin' LIMIT 1")) return { rows: [], rowCount: options.existingSuperAdmin ? 1 : 0 };
      if (sql.includes("FROM schema_migrations")) {
        const names = [
          "001_identity_authentication.sql", "002_super_admin_role.sql",
          "004_admin_mfa_foundation.sql", "006_admin_mfa_runtime.sql",
        ];
        return { rows: (options.migrationsMissing ? names.slice(1) : names).map((name) => ({ name }) as T), rowCount: options.migrationsMissing ? 3 : 4 };
      }
      if (sql.includes("FROM users WHERE lower(email)")) return { rows: [], rowCount: options.existingEmail ? 1 : 0 };
      if (sql.includes("SELECT code FROM roles")) return { rows: (options.roles ?? ["admin", "super_admin"]).map((code) => ({ code }) as T), rowCount: (options.roles ?? ["admin", "super_admin"]).length };
      if (sql.includes("INSERT INTO users")) return { rows: [{ id: "user-123" } as T], rowCount: 1 };
      if (sql.includes("INSERT INTO user_roles")) return { rows: [], rowCount: options.assignedRoleCount ?? 2 };
      if (sql.includes("INSERT INTO audit_logs") && options.failAudit) throw new Error("audit insert failed");
      return { rows: [], rowCount: 1 };
    },
    release() { released = true; },
  };
  const pool: BootstrapPool = {
    async connect() { return client; },
    async end() { ended = true; },
  };
  return { pool, statements, wasReleased: () => released, wasEnded: () => ended };
}

test("rejects a missing or incorrect confirmation before opening a database", async () => {
  const env = validEnv();
  env.KPF_CONFIRM_SUPER_ADMIN_BOOTSTRAP = "no";
  let opened = false;
  await assert.rejects(() => runSuperAdminBootstrap({
    env, poolFactory: () => { opened = true; throw new Error("must not connect"); },
  }), /confirmation is missing/);
  assert.equal(opened, false);
});

test("rejects a mismatched configured database host before connecting", async () => {
  const env = validEnv();
  env.KPF_EXPECTED_DATABASE_HOST = "other.example.test";
  let opened = false;
  await assert.rejects(() => runSuperAdminBootstrap({
    env, poolFactory: () => { opened = true; throw new Error("must not connect"); },
  }), /host does not match/);
  assert.equal(opened, false);
});

test("rolls back when the connected database name is wrong", async () => {
  const db = fakeDatabase({ databaseName: "production" });
  await assert.rejects(() => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => db.pool }), /database name does not match/);
  assert.ok(db.statements.includes("ROLLBACK"));
  assert.equal(db.statements.includes("COMMIT"), false);
});

test("refuses an existing Super Admin and rolls back", async () => {
  const db = fakeDatabase({ existingSuperAdmin: true });
  await assert.rejects(() => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => db.pool }), /already exists/);
  assert.ok(db.statements.includes("ROLLBACK"));
  assert.equal(db.statements.some((sql) => sql.includes("INSERT INTO users")), false);
});

test("refuses missing required migrations and rolls back", async () => {
  const db = fakeDatabase({ migrationsMissing: true });
  await assert.rejects(() => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => db.pool }), /migrations are not applied/);
  assert.ok(db.statements.includes("ROLLBACK"));
});

test("refuses duplicate email without mutating the account", async () => {
  const db = fakeDatabase({ existingEmail: true });
  await assert.rejects(() => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => db.pool }), /email already exists/);
  assert.ok(db.statements.includes("ROLLBACK"));
  assert.equal(db.statements.some((sql) => sql.includes("INSERT INTO users")), false);
});

test("refuses missing admin roles and rolls back", async () => {
  const db = fakeDatabase({ roles: ["admin"] });
  await assert.rejects(() => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => db.pool }), /Required admin roles are missing/);
  assert.ok(db.statements.includes("ROLLBACK"));
});

test("rolls back unless both admin roles are actually inserted", async () => {
  const db = fakeDatabase({ assignedRoleCount: 1 });
  await assert.rejects(
    () => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => db.pool }),
    /Both admin and super_admin roles must be assigned/,
  );
  assert.ok(db.statements.some((sql) => sql.includes("INSERT INTO users")));
  assert.ok(db.statements.some((sql) => sql.includes("INSERT INTO user_roles")));
  assert.ok(db.statements.includes("ROLLBACK"));
  assert.equal(db.statements.includes("COMMIT"), false);
  assert.equal(db.statements.some((sql) => sql.includes("INSERT INTO audit_logs")), false);
});

test("audit failure rolls back the account and role assignment transaction", async () => {
  const db = fakeDatabase({ failAudit: true });
  await assert.rejects(() => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => db.pool }), /audit insert failed/);
  assert.ok(db.statements.some((sql) => sql.includes("INSERT INTO users")));
  assert.ok(db.statements.some((sql) => sql.includes("INSERT INTO user_roles")));
  assert.ok(db.statements.includes("ROLLBACK"));
  assert.equal(db.statements.includes("COMMIT"), false);
});

test("creates one user, assigns both roles, writes audit, and commits", async () => {
  const db = fakeDatabase();
  const output: string[] = [];
  const id = await runSuperAdminBootstrap({
    env: validEnv(), poolFactory: () => db.pool, write: (message) => output.push(message),
  });
  assert.equal(id, "user-123");
  assert.equal(db.statements.filter((sql) => sql.includes("INSERT INTO users")).length, 1);
  assert.equal(db.statements.filter((sql) => sql.includes("INSERT INTO user_roles")).length, 1);
  assert.equal(db.statements.filter((sql) => sql.includes("INSERT INTO audit_logs")).length, 1);
  assert.ok(db.statements.includes("COMMIT"));
  assert.equal(db.statements.includes("ROLLBACK"), false);
  assert.match(output.join(""), /First Super Admin created: user-123/);
  assert.equal(db.wasReleased(), true);
  assert.equal(db.wasEnded(), true);
});


test("closes the pool if acquiring a database client fails", async () => {
  let ended = false;
  const pool: BootstrapPool = {
    async connect() { throw new Error("connection refused"); },
    async end() { ended = true; },
  };
  await assert.rejects(
    () => runSuperAdminBootstrap({ env: validEnv(), poolFactory: () => pool }),
    /connection refused/,
  );
  assert.equal(ended, true);
});
