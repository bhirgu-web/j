import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { ProfessionalPermissionGuard } from "./professional-permission.guard";

function makeGuard(users: Record<string, unknown>[], allowed = true, metadata: string | undefined = "kundli:compare") {
  const reflector = { getAllAndOverride: () => metadata };
  let databaseCalls = 0;
  const database = { query: async () => { databaseCalls += 1; return { rows: [{ allowed }] }; } };
  const guard = new ProfessionalPermissionGuard(reflector as never, database as never);
  const request = { adminUser: null, panditUser: null, jyotishiUser: null } as Record<string, unknown>;
  for (const user of users) {
    const audience = user.session_audience;
    if (audience === "admin" || audience === "super_admin") request.adminUser = user;
    if (audience === "pandit") request.panditUser = user;
    if (audience === "jyotishi") request.jyotishiUser = user;
  }
  const context = { getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => request }) };
  return { run: () => guard.canActivate(context as never), calls: () => databaseCalls };
}

test("professional permission guard accepts each supported actor with an explicit database grant", async () => {
  for (const [id, session_audience] of [["p1", "pandit"], ["j1", "jyotishi"], ["a1", "admin"], ["s1", "super_admin"]]) {
    assert.equal(await makeGuard([{ id, session_audience, must_change_password: false }]).run(), true);
  }
});

test("professional permission guard rejects missing metadata before querying permissions", async () => {
  for (const metadata of [undefined, ""]) {
    const guard = makeGuard([{ id: "p1", session_audience: "pandit" }], true, metadata);
    await assert.rejects(guard.run(), ForbiddenException);
    assert.equal(guard.calls(), 0);
  }
});

test("professional permission guard rejects missing, unknown, and multiple actor identities", async () => {
  await assert.rejects(makeGuard([]).run(), ForbiddenException);
  await assert.rejects(makeGuard([{ id: "c1", session_audience: "customer" }]).run(), ForbiddenException);
  await assert.rejects(makeGuard([
    { id: "a1", session_audience: "admin" },
    { id: "p1", session_audience: "pandit" },
  ]).run(), ForbiddenException);
});

test("professional permission guard rejects missing identity id, wrong audience, and temporary password sessions", async () => {
  await assert.rejects(makeGuard([{ session_audience: "pandit" }]).run(), ForbiddenException);
  await assert.rejects(makeGuard([{ id: "p1", session_audience: "jyotishi" }]).run(), ForbiddenException);
  await assert.rejects(makeGuard([{ id: "j1", session_audience: "jyotishi", must_change_password: true }]).run(), ForbiddenException);
});

test("professional permission guard rejects an actor without the explicit database permission", async () => {
  await assert.rejects(makeGuard([{ id: "j1", session_audience: "jyotishi" }], false).run(), ForbiddenException);
});
