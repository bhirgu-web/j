import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { hashPassword } from "./password";
import { AuthService } from "./auth.service";

test("login throttling locks a username after eight failed attempts across portal audiences", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  let failedAttempts = 0;
  let locked = false;
  const database = {
    query: async (sql: string) => {
      if (sql.includes("SELECT locked_until FROM auth_login_attempts")) {
        return { rows: locked ? [{ locked_until: new Date(Date.now() + 60_000) }] : [], rowCount: locked ? 1 : 0 };
      }
      if (sql.includes("FROM users u LEFT JOIN user_roles")) return { rows: [], rowCount: 0 };
      if (sql.includes("INSERT INTO auth_login_attempts")) {
        failedAttempts += 1;
        if (failedAttempts >= 8) locked = true;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO auth_login_events")) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected query in test: ${sql}`);
    },
  };
  const auth = new AuthService(database as never);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await assert.rejects(
      auth.login("AdminUser", "wrong-password", attempt % 2 === 0 ? "admin" : "super_admin"),
      (error: unknown) => error instanceof UnauthorizedException && error.message.includes("incorrect"),
    );
  }
  assert.equal(failedAttempts, 8);
  await assert.rejects(
    auth.login("adminuser", "wrong-password", "admin"),
    (error: unknown) => error instanceof UnauthorizedException && error.message.includes("15 minutes"),
  );
  assert.equal(failedAttempts, 8, "locked attempts must not increment the failure counter");
});


test("Super Admin login rejects mixed-role accounts and accepts only the exclusive Super Admin role", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  const passwordHash = await hashPassword("correct-super-admin-password");
  const calls: string[] = [];
  const makeDatabase = (roles: string[]) => ({
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes("SELECT locked_until FROM auth_login_attempts")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM users u LEFT JOIN user_roles")) return {
        rows: [{
          id: "super-admin-user", username: "root", display_name: "Root",
          password_hash: passwordHash, must_change_password: true, roles,
        }],
        rowCount: 1,
      };
      return { rows: [], rowCount: 1 };
    },
  });

  const mixedRoleAuth = new AuthService(makeDatabase(["super_admin", "admin"]) as never);
  await assert.rejects(
    mixedRoleAuth.login("root", "correct-super-admin-password", "super_admin"),
    ForbiddenException,
  );
  assert.equal(calls.some((sql) => sql.startsWith("INSERT INTO auth_sessions")), false);

  calls.length = 0;
  const exclusiveAuth = new AuthService(makeDatabase(["super_admin"]) as never);
  const result = await exclusiveAuth.login("root", "correct-super-admin-password", "super_admin");
  assert.equal(result.user.id, "super-admin-user");
  assert.equal(calls.some((sql) => sql.startsWith("INSERT INTO auth_sessions")), true);
});
