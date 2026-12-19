import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { AuthSessionService } from "./auth-session.service";

function fakeDatabase(options: { configured?: boolean; rowCount?: number; fail?: boolean } = {}) {
  const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
  return {
    calls,
    database: {
      configured: options.configured ?? true,
      query: async (sql: string, values: readonly unknown[] = []) => {
        calls.push({ sql, values });
        if (options.fail) throw new Error("database failure");
        return { rowCount: options.rowCount ?? 1, rows: [] };
      },
    },
  };
}

describe("AuthSessionService", () => {
  it("issues a 256-bit opaque token and stores only its SHA-256 digest", async () => {
    const fake = fakeDatabase();
    const service = new AuthSessionService(fake.database as never);
    const issued = await service.issue("user-123");
    assert.match(issued.token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(issued.token, "base64url").length, 32);
    assert.ok(issued.expiresAt.getTime() > Date.now());
    assert.deepEqual(fake.calls[0].values[1], createHash("sha256").update(issued.token).digest());
    assert.equal(fake.calls[0].sql.includes("status = 'active'"), true);
  });

  it("rejects session lifetimes outside the bounded range", async () => {
    const service = new AuthSessionService(fakeDatabase().database as never);
    await assert.rejects(() => service.issue("user-123", 10_000), RangeError);
    await assert.rejects(() => service.issue("user-123", 31 * 24 * 60 * 60 * 1000), RangeError);
  });

  it("rejects session creation when the account is not active", async () => {
    const service = new AuthSessionService(fakeDatabase({ rowCount: 0 }).database as never);
    await assert.rejects(() => service.issue("user-123"));
  });

  it("revokes a token by digest without persisting its plaintext", async () => {
    const fake = fakeDatabase();
    const service = new AuthSessionService(fake.database as never);
    const token = Buffer.alloc(32, 9).toString("base64url");
    await service.revoke(token);
    assert.deepEqual(fake.calls[0].values[0], createHash("sha256").update(token).digest());
    assert.equal(fake.calls[0].sql.includes("UPDATE auth_sessions"), true);
  });

  it("ignores malformed tokens during revocation", async () => {
    const fake = fakeDatabase();
    await new AuthSessionService(fake.database as never).revoke("invalid");
    assert.equal(fake.calls.length, 0);
  });
});
