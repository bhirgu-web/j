import assert from "node:assert/strict";
import test from "node:test";
import { hasRecentAdminMfa } from "./roles.guard";

test("privileged role MFA freshness accepts recent verification only", () => {
  const now = Date.now();
  assert.equal(hasRecentAdminMfa(new Date(now - 60_000).toISOString(), now), true);
  assert.equal(hasRecentAdminMfa(new Date(now - 10 * 60_000).toISOString(), now), false);
  assert.equal(hasRecentAdminMfa(null, now), false);
  assert.equal(hasRecentAdminMfa(undefined, now), false);
  assert.equal(hasRecentAdminMfa("not-a-date", now), false);
  assert.equal(hasRecentAdminMfa(new Date(now + 60_000).toISOString(), now), false);
});
