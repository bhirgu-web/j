import assert from "node:assert/strict";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import test from "node:test";
import { DatabaseService } from "../database/database.service";
import { AdminMfaRecoveryService } from "./admin-mfa-recovery.service";

const first: any = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "first@example.test",
  status: "active",
  emailVerified: true,
  roles: ["super_admin"],
  adminMfaVerifiedAt: new Date().toISOString(),
};
const second: any = {
  ...first,
  id: "22222222-2222-4222-8222-222222222222",
  email: "second@example.test",
};

test("MFA recovery request rejects self-recovery", async () => {
  const database = { withTransaction: async () => { throw new Error("transaction must not start"); } } as unknown as DatabaseService;
  const service = new AdminMfaRecoveryService(database);
  await assert.rejects(
    () => service.request(first, first.id, "Emergency recovery after device loss."),
    ForbiddenException,
  );
});

test("MFA recovery rejects mixed-role Super Admin identities before database access", async () => {
  let transactionCalls = 0;
  let queryCalls = 0;
  const database = {
    withTransaction: async () => { transactionCalls += 1; },
    query: async () => { queryCalls += 1; return { rows: [] }; },
  } as unknown as DatabaseService;
  const service = new AdminMfaRecoveryService(database);
  const mixedRoleUser = { ...first, roles: ["super_admin", "admin"] };

  await assert.rejects(
    () => service.request(mixedRoleUser, second.id, "Emergency recovery after administrator device loss."),
    ForbiddenException,
  );
  await assert.rejects(() => service.listPending(mixedRoleUser), ForbiddenException);
  await assert.rejects(
    () => service.decide(mixedRoleUser, "33333333-3333-4333-8333-333333333333", "approve"),
    ForbiddenException,
  );
  assert.equal(transactionCalls, 0);
  assert.equal(queryCalls, 0);
});

test("MFA recovery approval requires a different Super Admin", async () => {
  const database = {
    withTransaction: async <T>(work: (client: any) => Promise<T>) => work({
      query: async (sql: string) => ({
        rows: sql.includes("SELECT id, target_user_id")
          ? [{ id: "33333333-3333-4333-8333-333333333333", target_user_id: second.id,
               requested_by: first.id, request_reason: "Administrator device lost during travel.", status: "pending",
               expires_at: new Date(Date.now() + 60_000) }]
          : [],
        rowCount: 1,
      }),
    }),
  } as unknown as DatabaseService;
  const service = new AdminMfaRecoveryService(database);
  await assert.rejects(
    () => service.decide(first, "33333333-3333-4333-8333-333333333333", "approve"),
    ForbiddenException,
  );
});

test("MFA recovery rejection requires a meaningful reason", async () => {
  const database = { withTransaction: async () => { throw new Error("transaction must not start"); } } as unknown as DatabaseService;
  const service = new AdminMfaRecoveryService(database);
  await assert.rejects(
    () => service.decide(second, "33333333-3333-4333-8333-333333333333", "reject", "no"),
    ConflictException,
  );
});

test("MFA recovery target cannot approve their own reset", async () => {
  const database = {
    withTransaction: async <T>(work: (client: any) => Promise<T>) => work({
      query: async (sql: string) => ({
        rows: sql.includes("SELECT id, target_user_id")
          ? [{ id: "33333333-3333-4333-8333-333333333333", target_user_id: second.id,
               requested_by: first.id, request_reason: "Administrator device lost during travel.", status: "pending",
               expires_at: new Date(Date.now() + 60_000) }]
          : [],
        rowCount: 1,
      }),
    }),
  } as unknown as DatabaseService;
  const service = new AdminMfaRecoveryService(database);
  await assert.rejects(
    () => service.decide(second, "33333333-3333-4333-8333-333333333333", "approve"),
    ForbiddenException,
  );
});

test("MFA recovery approval atomically deletes the credential and revokes sessions", async () => {
  const statements: Array<{ sql: string; values?: unknown[] }> = [];
  const database = {
    withTransaction: async <T>(work: (client: any) => Promise<T>) => work({
      query: async (sql: string, values?: unknown[]) => {
        statements.push({ sql, values });
        if (sql.includes("SELECT id, target_user_id")) {
          return { rows: [{ id: "33333333-3333-4333-8333-333333333333", target_user_id: "44444444-4444-4444-8444-444444444444",
            requested_by: first.id, request_reason: "Administrator device lost during travel.", status: "pending",
            expires_at: new Date(Date.now() + 60_000) }], rowCount: 1 };
        }
        if (sql.includes("SELECT users.id, users.status")) {
          return { rows: [{ id: "44444444-4444-4444-8444-444444444444", status: "active", is_admin: true }], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      },
    }),
  } as unknown as DatabaseService;
  const service = new AdminMfaRecoveryService(database);
  const result = await service.decide(second, "33333333-3333-4333-8333-333333333333", "approve");
  assert.equal(result.mfaCredentialReset, true);
  assert.equal(result.sessionsRevoked, true);
  assert.ok(statements.some(({ sql }) => sql.includes("DELETE FROM admin_mfa_credentials")));
  assert.ok(statements.some(({ sql }) => sql.includes("UPDATE sessions SET revoked_at")));
  assert.ok(statements.some(({ values }) => values?.includes("admin.mfa.recovery_approved")));
});
