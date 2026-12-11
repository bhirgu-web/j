import assert from "node:assert/strict";
import { HttpException } from "@nestjs/common";
import test from "node:test";
import { DatabaseService } from "../database/database.service";
import { AdminMfaService } from "./admin-mfa.service";
import type { PublicUser } from "./auth.service";

const fresh = new Date().toISOString();
const superAdmin: PublicUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "root@example.test",
  status: "active",
  emailVerified: true,
  roles: ["super_admin"],
  adminMfaVerifiedAt: fresh,
};

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

test("MFA key rotation requires the exact super_admin role without mixed roles", async () => {
  let transactionCalls = 0;
  const database = {
    withTransaction: async () => { transactionCalls += 1; return { rotatedCredentials: 0 }; },
    query: async () => ({ rows: [], rowCount: 0 }),
  };
  const service = new AdminMfaService(database as unknown as DatabaseService);
  for (const roles of [["admin"], ["super_admin", "admin"], []]) {
    await assert.rejects(
      () => service.rotateEncryptionKeys({ ...superAdmin, roles }),
      (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 403,
    );
  }
  assert.equal(transactionCalls, 0);
});

test("MFA key rotation requires recent session MFA", async () => {
  const service = new AdminMfaService({ query: async () => ({ rows: [], rowCount: 0 }) } as unknown as DatabaseService);
  await assert.rejects(
    () => service.rotateEncryptionKeys({
      ...superAdmin,
      adminMfaVerifiedAt: new Date(Date.now() - 11 * 60_000).toISOString(),
    }),
    (error: unknown) => (error as { getStatus?: () => number }).getStatus?.() === 403,
  );
});

test("MFA key rotation fails closed before writing when an old key is missing", async () => {
  const previousKey = process.env.ADMIN_MFA_ENCRYPTION_KEY;
  const previousKeyring = process.env.ADMIN_MFA_ENCRYPTION_KEYS;
  const previousVersion = process.env.ADMIN_MFA_KEY_VERSION;
  const newKey = Buffer.alloc(32, 9).toString("hex");
  process.env.ADMIN_MFA_ENCRYPTION_KEYS = JSON.stringify({ "key-v2": newKey });
  process.env.ADMIN_MFA_KEY_VERSION = "key-v2";
  delete process.env.ADMIN_MFA_ENCRYPTION_KEY;
  let writes = 0;
  const statements: string[] = [];
  const client = {
    query: async (sql: string) => {
      statements.push(sql);
      if (sql.includes("LOCK TABLE admin_mfa_credentials")) return { rows: [], rowCount: 0 };
      if (sql.includes("SELECT id, user_id")) {
        return {
          rows: [{
            id: "22222222-2222-4222-8222-222222222222",
            user_id: superAdmin.id,
            secret_ciphertext: Buffer.from("ciphertext"),
            secret_iv: Buffer.alloc(12),
            secret_auth_tag: Buffer.alloc(16),
            encryption_key_version: "key-v1",
            confirmed_at: new Date(),
            enrollment_expires_at: null,
          }],
          rowCount: 1,
        };
      }
      writes += 1;
      return { rows: [], rowCount: 1 };
    },
  };
  const database = {
    withTransaction: async <T>(work: (transactionClient: typeof client) => Promise<T>) => work(client),
  };
  try {
    const service = new AdminMfaService(database as unknown as DatabaseService);
    await assert.rejects(
      () => service.rotateEncryptionKeys(superAdmin),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 503,
    );
    assert.equal(writes, 0);
    assert.ok(statements.some((sql) => sql.includes("FOR UPDATE")));
  } finally {
    restoreEnv("ADMIN_MFA_ENCRYPTION_KEY", previousKey);
    restoreEnv("ADMIN_MFA_ENCRYPTION_KEYS", previousKeyring);
    restoreEnv("ADMIN_MFA_KEY_VERSION", previousVersion);
  }
});
