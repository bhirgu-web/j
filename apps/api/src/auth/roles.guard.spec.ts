import assert from "node:assert/strict";
import test from "node:test";
import { hasExactSuperAdminRole, hasRecentAdminMfa } from "./roles.guard";

test("privileged role MFA freshness accepts recent verification only", () => {
  const now = Date.now();
  assert.equal(hasRecentAdminMfa(new Date(now - 60_000).toISOString(), now), true);
  assert.equal(hasRecentAdminMfa(new Date(now - 10 * 60_000).toISOString(), now), false);
  assert.equal(hasRecentAdminMfa(null, now), false);
  assert.equal(hasRecentAdminMfa(undefined, now), false);
  assert.equal(hasRecentAdminMfa("not-a-date", now), false);
  assert.equal(hasRecentAdminMfa(new Date(now + 60_000).toISOString(), now), false);
});


test("exclusive Super Admin route policy rejects mixed and non-Super-Admin roles", () => {
  assert.equal(hasExactSuperAdminRole(["super_admin"]), true);
  assert.equal(hasExactSuperAdminRole(["super_admin", "admin"]), false);
  assert.equal(hasExactSuperAdminRole(["super_admin", "reviewer"]), false);
  assert.equal(hasExactSuperAdminRole(["admin"]), false);
  assert.equal(hasExactSuperAdminRole([]), false);
});
