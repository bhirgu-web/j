import "reflect-metadata";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ExecutionContext } from "@nestjs/common";
import { AuthorizationGuard } from "./authorization.guard";
import { ROLE_METADATA_KEY, Roles } from "./roles";

function context(user: unknown): ExecutionContext {
  const handler = () => undefined;
  class TestController {}
  return {
    getHandler: () => handler,
    getClass: () => TestController,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guardFor(required: unknown): AuthorizationGuard {
  return new AuthorizationGuard({
    getAllAndOverride: () => required,
  } as never);
}

describe("AuthorizationGuard", () => {
  it("leaves routes without role metadata unchanged", () => {
    assert.equal(guardFor(undefined).canActivate(context(undefined)), true);
  });

  it("denies requests without an authenticated principal", () => {
    assert.equal(guardFor(["admin"]).canActivate(context(undefined)), false);
  });

  it("denies malformed or unknown role claims", () => {
    assert.equal(
      guardFor(["admin"]).canActivate(context({ userId: "u1", roles: ["root"] })),
      false,
    );
    assert.equal(
      guardFor(["admin"]).canActivate(context({ userId: "", roles: ["admin"] })),
      false,
    );
  });

  it("allows a principal with one explicitly required role", () => {
    assert.equal(
      guardFor(["pandit", "jyotishi"]).canActivate(
        context({ userId: "u1", roles: ["jyotishi"] }),
      ),
      true,
    );
  });

  it("denies a valid principal with insufficient privileges", () => {
    assert.equal(
      guardFor(["admin"]).canActivate(
        context({ userId: "u1", roles: ["customer"] }),
      ),
      false,
    );
  });

  it("does not silently elevate super_admin above explicit policy", () => {
    assert.equal(
      guardFor(["admin"]).canActivate(
        context({ userId: "u1", roles: ["super_admin"] }),
      ),
      false,
    );
  });

  it("rejects empty role declarations and records role metadata", () => {
    assert.throws(() => Roles(), /at least one role/);
    class ProtectedController {
      @Roles("admin", "super_admin")
      protectedAction() {}
    }
    assert.deepEqual(
      Reflect.getMetadata(ROLE_METADATA_KEY, ProtectedController.prototype.protectedAction),
      ["admin", "super_admin"],
    );
  });
});
