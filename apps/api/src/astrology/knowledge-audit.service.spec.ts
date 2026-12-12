import assert from "node:assert/strict";
import test from "node:test";
import { KnowledgeAuditService } from "./knowledge-audit.service";

const validEvent = {
  eventId: "evt-test-1",
  occurredAtUtc: "2026-01-01T00:00:00.000Z",
  actorId: "super-admin-1",
  actorRole: "super_admin" as const,
  action: "rule:approve" as const,
  targetType: "rule" as const,
  targetId: "rule-1",
  targetVersion: "1.0.0",
  outcome: "completed" as const,
  reason: "Approved after source review.",
  correlationId: "request-test-1",
};

test("audit service appends validated events using parameterized SQL", async () => {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const database = {
    query: async (sql: string, values: unknown[]) => {
      calls.push({ sql, values });
      return { rows: [], rowCount: 1 };
    },
  };
  const service = new KnowledgeAuditService(database as never);
  await service.append(validEvent);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /INSERT INTO astrology_knowledge_audit_events/);
  assert.equal(calls[0].values[0], "evt-test-1");
  assert.equal(calls[0].values[10], "request-test-1");
});

test("audit service rejects invalid events before touching the database", async () => {
  let called = false;
  const database = { query: async () => { called = true; return { rows: [] }; } };
  const service = new KnowledgeAuditService(database as never);
  await assert.rejects(() => service.append({ ...validEvent, occurredAtUtc: "not-a-date" }));
  assert.equal(called, false);
});
