import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { UnauthorizedException, ServiceUnavailableException, ExecutionContext } from "@nestjs/common";
import { AuthSessionGuard } from "./auth-session.guard";

function context(cookie?: string): ExecutionContext {
  const request: { headers: { cookie?: string }; user?: unknown } = { headers: { cookie } };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    request,
  } as unknown as ExecutionContext;
}

const validToken = Buffer.alloc(32, 7).toString("base64url");

function database(rows: unknown[] = [], configured = true, failure = false) {
  return {
    configured,
    query: async (_sql: string, _values: readonly unknown[]) => {
      if (failure) throw new Error("db failure");
      return { rows };
    },
  };
}

describe("AuthSessionGuard", () => {
  it("rejects a missing cookie", async () => {
    await assert.rejects(
      () => new AuthSessionGuard(database() as never).canActivate(context()),
      UnauthorizedException,
    );
  });

  it("rejects malformed and duplicate session cookies", async () => {
    for (const cookie of ["kp_session=bad", `kp_session=${validToken}; kp_session=${validToken}`]) {
      await assert.rejects(
        () => new AuthSessionGuard(database() as never).canActivate(context(cookie)),
        UnauthorizedException,
      );
    }
  });

  it("fails closed when session storage is not configured", async () => {
    await assert.rejects(
      () => new AuthSessionGuard(database([], false) as never)
        .canActivate(context(`kp_session=${validToken}`)),
      ServiceUnavailableException,
    );
  });

  it("fails closed when the database query fails", async () => {
    await assert.rejects(
      () => new AuthSessionGuard(database([], true, true) as never)
        .canActivate(context(`kp_session=${validToken}`)),
      ServiceUnavailableException,
    );
  });

  it("rejects an unknown or expired session", async () => {
    await assert.rejects(
      () => new AuthSessionGuard(database() as never)
        .canActivate(context(`kp_session=${validToken}`)),
      UnauthorizedException,
    );
  });

  it("attaches the database-derived identity and roles", async () => {
    const requestContext = context(`kp_session=${validToken}`);
    const result = await new AuthSessionGuard(
      database([{ user_id: "user-1", roles: ["customer", "jyotishi"] }]) as never,
    ).canActivate(requestContext);
    assert.equal(result, true);
    assert.deepEqual((requestContext as unknown as { request: { user: unknown } }).request.user, {
      userId: "user-1",
      roles: ["customer", "jyotishi"],
    });
  });

  it("rejects role values outside the platform vocabulary", async () => {
    await assert.rejects(
      () => new AuthSessionGuard(
        database([{ user_id: "user-1", roles: ["admin", "owner"] }]) as never,
      ).canActivate(context(`kp_session=${validToken}`)),
      UnauthorizedException,
    );
  });
});
