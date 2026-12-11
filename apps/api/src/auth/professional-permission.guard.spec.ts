import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { ProfessionalPermissionGuard } from "./professional-permission.guard";

function makeGuard(
  users: Record<string, unknown>[],
  allowed = true,
  metadata: string | null = "kundli:compare",
  overrides: Record<string, unknown> = {},
) {
  const reflector = { getAllAndOverride: () => metadata };
  let databaseCalls = 0;
  const database = { query: async () => { databaseCalls += 1; return { rows: [{ allowed }] }; } };
  const guard = new ProfessionalPermissionGuard(reflector as never, database as never);
  const request: Record<string, unknown> = { adminUser: null, panditUser: null, jyotishiUser: null };
  for (const user of users) {
    const audience = user.session_audience;
    if (audience === "admin" || audience === "super_admin") request.adminUser = user;
    if (audience === "pandit") request.panditUser = user;
    if (audience === "jyotishi") request.jyotishiUser = user;
  }
  Object.assign(request, overrides);
  const context = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => request }) };
  return { run: () => guard.canActivate(context as never), calls: () => databaseCalls };
}

test("professional permission guard accepts each supported actor with an explicit database grant", async () => {
  for (const [id, session_audience] of [["p1", "pandit"], ["j1", "jyotishi"], ["a1", "admin"], ["s1", "super_admin"]]) {
    assert.equal(await makeGuard([{ id, session_audience, must_change_password: false }]).run(), true);
  }
});

test("professional permission guard rejects missing metadata before querying permissions", async () => {
  const guard = makeGuard([{ id: "p1", session_audience: "pandit" }], true, null);
  await assert.rejects(guard.run(), ForbiddenException);
  assert.equal(guard.calls(), 0);
});

test("professional permission guard rejects missing, unknown, and multiple actor identities", async () => {
  await assert.rejects(makeGuard([]).run(), ForbiddenException);
  await assert.rejects(makeGuard([{ id: "c1", session_audience: "customer" }]).run(), ForbiddenException);
  await assert.rejects(makeGuard([], true, "kundli:compare", {
    jyotishiUser: { id: "p1", session_audience: "pandit" },
  }).run(), ForbiddenException);
  await assert.rejects(makeGuard([
    { id: "a1", session_audience: "admin" },
    { id: "p1", session_audience: "pandit" },
  ]).run(), ForbiddenException);
});

test("professional permission guard rejects missing identity id and temporary password sessions", async () => {
  await assert.rejects(makeGuard([{ session_audience: "pandit" }]).run(), ForbiddenException);
  await assert.rejects(makeGuard([{ id: "j1", session_audience: "jyotishi", must_change_password: true }]).run(), ForbiddenException);
});

test("professional permission guard rejects an actor without the explicit database permission", async () => {
  await assert.rejects(makeGuard([{ id: "j1", session_audience: "jyotishi" }], false).run(), ForbiddenException);
});


test("professional permission guard rejects blank permission metadata without querying permissions", async () => {
  for (const metadata of ["", "   "]) {
    const guard = makeGuard([{ id: "p1", session_audience: "pandit", must_change_password: false }], true, metadata);
    await assert.rejects(guard.run(), ForbiddenException);
    assert.equal(guard.calls(), 0);
  }
});

test("professional permission guard rejects an identity placed in the wrong request audience slot", async () => {
  const guard = makeGuard([], true, "kundli:compare", {
    panditUser: { id: "p1", session_audience: "admin", must_change_password: false },
  });
  await assert.rejects(guard.run(), ForbiddenException);
  assert.equal(guard.calls(), 0);
});
