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
