import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { Pool } from "pg";
import { DatabaseService } from "../database/database.service";
import { AdminMfaRecoveryService } from "./admin-mfa-recovery.service";
import type { PublicUser } from "./auth.service";

test("dual-approval MFA recovery deletes credentials and revokes sessions atomically in PostgreSQL", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const adminPool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const schema = `kpf_mfa_recovery_it_${randomBytes(6).toString("hex")}`;
  await adminPool.query(`CREATE SCHEMA "${schema}"`);
  const pool = new Pool({
    connectionString: process.env.TEST_DATABASE_URL,
    options: `-c search_path=${schema}`,
    max: 3,
  });

  try {
    await pool.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL UNIQUE,
        status text NOT NULL
      );
      CREATE TABLE roles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code text NOT NULL UNIQUE,
        label text NOT NULL
      );
      CREATE TABLE user_roles (
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role_id uuid NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
        PRIMARY KEY (user_id, role_id)
      );
      CREATE TABLE sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash char(64) NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        revoked_at timestamptz,
        ip_hash char(64),
        user_agent text
      );
      CREATE TABLE audit_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        action text NOT NULL,
        entity_type text NOT NULL,
        entity_id text,
        event_type text,
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    for (const name of [
      "004_admin_mfa_foundation.sql",
      "006_admin_mfa_runtime.sql",
      "007_admin_mfa_dual_approval_recovery.sql",
    ]) {
      const sql = readFileSync(join(__dirname, "../../database/migrations", name), "utf8");
      await pool.query(sql);
    }

    const ids = {
      requester: "11111111-1111-4111-8111-111111111111",
      approver: "22222222-2222-4222-8222-222222222222",
      target: "33333333-3333-4333-8333-333333333333",
    };
    for (const [key, id] of Object.entries(ids)) {
      await pool.query(
        "INSERT INTO users (id, email, status) VALUES ($1, $2, 'active')",
        [id, `${key}@example.test`],
      );
    }
    await pool.query(
      "INSERT INTO roles (code, label) VALUES ('admin', 'Administrator'), ('super_admin', 'Super Administrator')",
    );
    await pool.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1::uuid, id FROM roles WHERE code = 'super_admin'
       UNION ALL
       SELECT $2::uuid, id FROM roles WHERE code = 'super_admin'
       UNION ALL
       SELECT $3::uuid, id FROM roles WHERE code = 'admin'`,
      [ids.requester, ids.approver, ids.target],
    );

    const credentialId = "44444444-4444-4444-8444-444444444444";
    await pool.query(
      `INSERT INTO admin_mfa_credentials
       (id, user_id, secret_ciphertext, secret_iv, secret_auth_tag, encryption_key_version, confirmed_at)
       VALUES ($1, $2, $3, $4, $5, 'integration-v1', now())`,
      [credentialId, ids.target, randomBytes(32), randomBytes(12), randomBytes(16)],
    );
    await pool.query(
      "INSERT INTO admin_mfa_recovery_codes (credential_id, code_hash) VALUES ($1, $2)",
      [credentialId, randomBytes(32).toString("hex")],
    );
    await pool.query(
      "INSERT INTO sessions (user_id, token_hash, expires_at, mfa_verified_at, mfa_method) VALUES ($1, $2, now() + interval '1 hour', now(), 'totp')",
      [ids.target, randomBytes(32).toString("hex")],
    );

    const database = {
      query: (sql: string, values?: unknown[]) => pool.query(sql, values as never[] | undefined),
      withTransaction: async <T>(work: (client: import("pg").PoolClient) => Promise<T>) => {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await work(client);
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    } as unknown as DatabaseService;
    const recovery = new AdminMfaRecoveryService(database);
    const requester: PublicUser = {
      id: ids.requester, email: "requester@example.test", status: "active",
      emailVerified: true, roles: ["super_admin"], adminMfaVerifiedAt: new Date().toISOString(),
    };
    const approver: PublicUser = {
      id: ids.approver, email: "approver@example.test", status: "active",
      emailVerified: true, roles: ["super_admin"], adminMfaVerifiedAt: new Date().toISOString(),
    };

    const request = await recovery.request(
      requester, ids.target, "Administrator lost the registered authenticator during travel.",
    );
    assert.equal(request.status, "pending");

    await assert.rejects(
      () => recovery.decide(requester, request.requestId, "approve"),
      (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 403,
    );

    const result = await recovery.decide(approver, request.requestId, "approve");
    assert.equal(result.status, "approved");
    assert.equal(result.mfaCredentialReset, true);
    assert.equal(result.sessionsRevoked, true);

    const credential = await pool.query(
      "SELECT count(*)::int AS count FROM admin_mfa_credentials WHERE user_id = $1",
      [ids.target],
    );
    assert.equal(credential.rows[0].count, 0);
    const codes = await pool.query("SELECT count(*)::int AS count FROM admin_mfa_recovery_codes");
    assert.equal(codes.rows[0].count, 0);
    const sessions = await pool.query(
      "SELECT revoked_at, mfa_verified_at, mfa_method FROM sessions WHERE user_id = $1",
      [ids.target],
    );
    assert.equal(sessions.rows.length, 1);
    assert.ok(sessions.rows[0].revoked_at);
    assert.equal(sessions.rows[0].mfa_verified_at, null);
    assert.equal(sessions.rows[0].mfa_method, null);

    const audit = await pool.query(
      "SELECT action, actor_user_id, target_user_id FROM audit_logs WHERE action IN ('admin.mfa.recovery_requested', 'admin.mfa.recovery_approved') ORDER BY action",
    );
    assert.equal(audit.rows.length, 2);
    assert.deepEqual(
      audit.rows.map((row) => [row.action, row.actor_user_id, row.target_user_id]),
      [
        ["admin.mfa.recovery_approved", ids.approver, ids.target],
        ["admin.mfa.recovery_requested", ids.requester, ids.target],
      ],
    );
  } finally {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  }
});
