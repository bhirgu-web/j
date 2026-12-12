import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";
import { PanditReviewService } from "./pandit-review.service";

test("approval atomically verifies profile, assigns Pandit role, and audits", async () => {
  let sql = "";
  let values: unknown[] = [];
  const database = {
    query: async (statement: string, parameters: unknown[]) => {
      sql = statement;
      values = parameters;
      return { rows: [{ id: "profile-1", user_id: "user-2" }] };
    },
  };
  const service = new PanditReviewService(database as never);
  const result = await service.approve("profile-1", "reviewer-1");
  assert.deepEqual(result, { id: "profile-1", userId: "user-2" });
  assert.match(sql, /verification_status = 'verified'/);
  assert.match(sql, /INSERT INTO user_roles/);
  assert.match(sql, /pandit.approved/);
  assert.deepEqual(values, ["profile-1", "reviewer-1"]);
});

test("rejection requires a pending application and writes an audit event", async () => {
  let sql = "";
  let values: unknown[] = [];
  const database = {
    query: async (statement: string, parameters: unknown[]) => {
      sql = statement;
      values = parameters;
      return { rows: [{ id: "profile-1", user_id: "user-2" }] };
    },
  };
  const service = new PanditReviewService(database as never);
  await service.reject("profile-1", "reviewer-1", "Insufficient verification details.");
  assert.match(sql, /verification_status = 'rejected'/);
  assert.match(sql, /pandit.rejected/);
  assert.doesNotMatch(sql, /INSERT INTO user_roles/);
  assert.deepEqual(values, ["profile-1", "reviewer-1", "Insufficient verification details."]);
});

test("stale application decision returns not found", async () => {
  const database = { query: async () => ({ rows: [] }) };
  const service = new PanditReviewService(database as never);
  await assert.rejects(() => service.approve("profile-1", "reviewer-1"), NotFoundException);
});
