import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { PanditApplicationService } from "./pandit-application.service";

test("creates an application in applied state without assigning a role", async () => {
  let sql = "";
  let values: unknown[] = [];
  const database = {
    query: async (statement: string, parameters: unknown[]) => {
      sql = statement;
      values = parameters;
      return { rows: [{ id: "profile-1", public_name: "Acharya", verification_status: "applied" }] };
    },
  };
  const service = new PanditApplicationService(database as never);
  const result = await service.apply("user-1", { publicName: "Acharya", bio: "Vedic astrology", experienceYears: 8 });
  assert.equal(result.verification_status, "applied");
  assert.match(sql, /INSERT INTO pandit_profiles/);
  assert.doesNotMatch(sql, /INSERT INTO user_roles/i);
  assert.deepEqual(values, ["user-1", "Acharya", "Vedic astrology", 8]);
});

test("duplicate application returns a conflict", async () => {
  const database = {
    query: async () => { throw Object.assign(new Error("unique violation"), { code: "23505" }); },
  };
  const service = new PanditApplicationService(database as never);
  await assert.rejects(
    () => service.apply("user-1", { publicName: "Acharya" }),
    ConflictException,
  );
});

test("application status lookup is scoped to the authenticated user ID", async () => {
  let sql = "";
  let values: unknown[] = [];
  const database = {
    query: async (statement: string, parameters: unknown[]) => {
      sql = statement;
      values = parameters;
      return { rows: [{ id: "profile-1", verification_status: "under_review" }] };
    },
  };
  const service = new PanditApplicationService(database as never);
  const result = await service.getMine("user-7");
  assert.equal(result?.verification_status, "under_review");
  assert.match(sql, /WHERE user_id = \$1/);
  assert.deepEqual(values, ["user-7"]);
});
