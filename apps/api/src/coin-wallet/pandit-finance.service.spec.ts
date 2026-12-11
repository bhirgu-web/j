import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { PanditFinanceService } from "./pandit-finance.service";

const profileId = "11111111-1111-4111-8111-111111111111";
const batchId = "22222222-2222-4222-8222-222222222222";

function fixture() {
  const queries: { sql: string; values: unknown[] }[] = [];
  const database = {
    async query(sql: string, values: unknown[] = []) {
      queries.push({ sql, values });
      if (sql.includes("SELECT id FROM pandit_profiles")) return { rows: [{ id: profileId }], rowCount: 1 };
      if (sql.includes("FROM pandit_earning_entries WHERE pandit_profile_id")) return { rows: [{ id: "earning-1", amountPaise: null, status: "policy_pending" }], rowCount: 1 };
      if (sql.includes("FROM pandit_settlement_batches WHERE pandit_profile_id")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM pandit_earning_entries e")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM pandit_settlement_batches b")) return { rows: [], rowCount: 0 };
      throw new Error("Unexpected SQL: " + sql);
    },
    getPool() {
      return {
        async connect() {
          return {
            async query(sql: string, values: unknown[] = []) {
              queries.push({ sql, values });
              if (sql.includes("SELECT id, prepared_by, approved_by, status") || sql.includes("SELECT id, prepared_by, status")) return { rows: [{ id: batchId, prepared_by: "admin-maker", status: "pending_review" }], rowCount: 1 };
              return { rows: [], rowCount: 0 };
            },
            release() {},
          };
        },
      };
    },
  };
  return { service: new PanditFinanceService(database as unknown as DatabaseService), queries };
}

test("Pandit finance statement is scoped to the authenticated user's Pandit profile", async () => {
  const { service, queries } = fixture();
  const result = await service.listMyFinance("pandit-user");
  assert.equal(result.earnings.length, 1);
  assert.ok(queries.some((item) => item.values[0] === "pandit-user" && item.sql.includes("pandit_profiles")));
  assert.ok(queries.some((item) => item.values[0] === profileId && item.sql.includes("pandit_settlement_batches")));
});

test("invalid earning and settlement filters are rejected", async () => {
  const { service } = fixture();
  await assert.rejects(() => service.listAdminEarnings("all"), /Invalid earning status/);
  await assert.rejects(() => service.listAdminSettlements("processing"), /Invalid settlement status/);
});

test("settlement preparer cannot approve their own batch", async () => {
  const { service, queries } = fixture();
  await assert.rejects(
    () => service.review({ id: "admin-maker" }, batchId, "approve", "Reviewed"),
    /cannot approve their own batch/,
  );
  assert.ok(queries.some((item) => item.sql === "ROLLBACK"));
  assert.ok(!queries.some((item) => item.sql.includes("UPDATE pandit_settlement_batches")));
});

test("settlement payment reference rejects multiline or blank values", async () => {
  const { service } = fixture();
  await assert.rejects(
    () => service.recordPayment({ id: "finance-user" }, batchId, { paymentReference: "ref\nforged" }),
    /valid external payment reference/,
  );
});

test("draft creation rejects invalid Pandit profile and malformed earning IDs before opening a transaction", async () => {
  const { service, queries } = fixture();
  await assert.rejects(
    () => service.createDraft({ id: "finance-user" }, { panditProfileId: "not-a-uuid", earningEntryIds: [batchId] }),
    /valid Pandit profile/,
  );
  await assert.rejects(
    () => service.createDraft({ id: "finance-user" }, { panditProfileId: profileId, earningEntryIds: ["not-a-uuid"] }),
    /unique earning entry IDs/,
  );
  await assert.rejects(
    () => service.createDraft({ id: "finance-user" }, { panditProfileId: profileId, earningEntryIds: [batchId, batchId] }),
    /unique earning entry IDs/,
  );
  assert.equal(queries.length, 0);
});

test("draft submission rejects malformed settlement IDs without database access", async () => {
  const { service, queries } = fixture();
  await assert.rejects(() => service.submitDraft({ id: "maker" }, "bad-id"), /Invalid settlement ID/);
  assert.equal(queries.length, 0);
});

test("settlement review rejects unsupported decisions and missing reasons", async () => {
  const { service, queries } = fixture();
  await assert.rejects(() => service.review({ id: "reviewer" }, batchId, "pay", "Reason"), /Decision must be approve or reject/);
  await assert.rejects(() => service.review({ id: "reviewer" }, batchId, "reject", " "), /review reason/);
  assert.equal(queries.length, 0);
});

test("external payment recording rejects invalid dates before database access", async () => {
  const { service, queries } = fixture();
  await assert.rejects(
    () => service.recordPayment({ id: "finance-user" }, batchId, { paymentReference: "BANK-REF-1", paidAt: "not-a-date" }),
    /Invalid payment date/,
  );
  await assert.rejects(
    () => service.recordPayment({ id: "finance-user" }, batchId, { paymentReference: "BANK-REF-2", paidAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() }),
    /Invalid payment date/,
  );
  assert.equal(queries.length, 0);
});


test("earning source detail rejects malformed IDs before querying", async () => {
  const { service, queries } = fixture();
  await assert.rejects(() => service.getAdminEarningDetail("bad-id"), /Invalid earning entry ID/);
  assert.equal(queries.length, 0);
});

test("earning source detail returns rate snapshot, coin debits and session events without customer contact fields", async () => {
  const detailQueries: { sql: string; values: unknown[] }[] = [];
  const database = {
    async query(sql: string, values: unknown[] = []) {
      detailQueries.push({ sql, values });
      if (sql.includes("FROM pandit_earning_entries e")) return { rows: [{
        id: batchId, bookingId: "33333333-3333-4333-8333-333333333333",
        sessionId: "44444444-4444-4444-8444-444444444444", bookingStatus: "completed",
        consultationMode: "video", sessionStatus: "ended", stopReason: "balance_exhausted",
        rateSnapshot: { billingUnit: "per_minute", coinsPerUnit: 5 },
        startedAt: new Date("2026-01-01T10:00:00Z"), endedAt: new Date("2026-01-01T10:05:00Z"),
      }], rowCount: 1 };
      if (sql.includes("FROM coin_transactions")) return { rows: [{
        id: "coin-debit-1", amountCoins: "5", balanceAfter: "10", createdAt: new Date("2026-01-01T10:01:00Z"),
      }], rowCount: 1 };
      if (sql.includes("FROM consultation_session_events")) return { rows: [{
        id: "session-event-1", eventType: "balance_exhausted", deliveryStatus: "delivered",
        deliveryAttempts: 1, createdAt: new Date("2026-01-01T10:05:00Z"), deliveredAt: new Date("2026-01-01T10:05:01Z"),
      }], rowCount: 1 };
      throw new Error("Unexpected SQL: " + sql);
    },
  };
  const service = new PanditFinanceService(database as unknown as DatabaseService);
  const result = await service.getAdminEarningDetail(batchId);
  assert.equal(result.entry.stopReason, "balance_exhausted");
  assert.equal(result.entry.rateSnapshot?.billingUnit, "per_minute");
  assert.equal(result.coinDebits.length, 1);
  assert.equal(result.sessionEvents.length, 1);
  assert.equal(result.reconciliationState, "no_open_reconciliation_flag");
  assert.ok(detailQueries.every((query) => !/email|phone|mobile/i.test(query.sql)));
});


function transactionService(handler: (sql: string, values: unknown[]) => { rows?: unknown[]; rowCount?: number }) {
  const queries: { sql: string; values: unknown[] }[] = [];
  const database = {
    getPool() {
      return {
        async connect() {
          return {
            async query(sql: string, values: unknown[] = []) {
              queries.push({ sql, values });
              return { rows: [], rowCount: 0, ...handler(sql, values) };
            },
            release() {},
          };
        },
      };
    },
  };
  return { service: new PanditFinanceService(database as unknown as DatabaseService), queries };
}

test("settlement draft locks eligible entries and commits one batch with lines", async () => {
  const { service, queries } = transactionService((sql) => {
    if (sql.includes("SELECT id, pandit_profile_id, pandit_amount_paise, status")) return {
      rows: [
        { id: batchId, pandit_profile_id: profileId, pandit_amount_paise: "250", status: "eligible" },
        { id: "33333333-3333-4333-8333-333333333333", pandit_profile_id: profileId, pandit_amount_paise: "350", status: "eligible" },
      ],
    };
    return {};
  });
  const result = await service.createDraft({ id: "maker" }, {
    panditProfileId: profileId,
    earningEntryIds: [batchId, "33333333-3333-4333-8333-333333333333"],
  });
  assert.equal(result.amountPaise, "600");
  assert.equal(result.status, "draft");
  assert.equal(queries.filter((q) => q.sql.includes("INSERT INTO pandit_settlement_lines")).length, 2);
  assert.ok(queries.some((q) => q.sql === "COMMIT"));
});

test("settlement draft submission transitions only a draft prepared by the actor", async () => {
  const { service, queries } = transactionService((sql) => {
    if (sql.includes("SELECT id, prepared_by, approved_by, status")) return {
      rows: [{ id: batchId, prepared_by: "maker", status: "draft", batchNumber: "KPFJ-SET-1", amountPaise: "600" }],
    };
    return {};
  });
  const result = await service.submitDraft({ id: "maker" }, batchId);
  assert.equal(result.status, "pending_review");
  assert.ok(queries.some((q) => q.sql.includes("SET status='pending_review'")));
  assert.ok(queries.some((q) => q.sql === "COMMIT"));
});

test("settlement rejection releases reserved earning lines", async () => {
  const { service, queries } = transactionService((sql) => {
    if (sql.includes("SELECT id, prepared_by, approved_by, status")) return {
      rows: [{ id: batchId, prepared_by: "maker", status: "pending_review" }],
    };
    return {};
  });
  const result = await service.review({ id: "reviewer" }, batchId, "reject", "Source documents incomplete");
  assert.equal(result.status, "rejected");
  assert.ok(queries.some((q) => q.sql.includes("SET released_at=now()")));
  assert.ok(queries.some((q) => q.sql === "COMMIT"));
});

test("settlement approval rechecks every earning line before commit", async () => {
  const { service, queries } = transactionService((sql) => {
    if (sql.includes("SELECT id, prepared_by, approved_by, status")) return {
      rows: [{ id: batchId, prepared_by: "maker", status: "pending_review" }],
    };
    if (sql.includes("SELECT e.id FROM pandit_settlement_lines")) return {
      rows: [{ id: "earning-a" }, { id: "earning-b" }],
    };
    if (sql.includes("SELECT count(*)::int AS count")) return { rows: [{ count: 2 }] };
    return {};
  });
  const result = await service.review({ id: "reviewer" }, batchId, "approve", "Verified source records");
  assert.equal(result.status, "approved");
  assert.ok(queries.some((q) => q.sql.includes("FOR UPDATE OF e")));
  assert.ok(queries.some((q) => q.sql === "COMMIT"));
});

test("external payment recording atomically settles every line and records the reference", async () => {
  const { service, queries } = transactionService((sql) => {
    if (sql.includes("SELECT id, prepared_by, approved_by, status")) return {
      rows: [{ id: batchId, prepared_by: "maker", approved_by: "reviewer", status: "approved" }],
    };
    if (sql.includes("SELECT earning_entry_id, amount_paise")) return {
      rows: [
        { earning_entry_id: "earning-a", amount_paise: "250" },
        { earning_entry_id: "earning-b", amount_paise: "350" },
      ],
    };
    if (sql.includes("UPDATE pandit_earning_entries")) return {
      rows: [{ id: "earning-a" }, { id: "earning-b" }],
    };
    return {};
  });
  const result = await service.recordPayment({ id: "finance-operator" }, batchId, { paymentReference: "BANK-REF-2026-01" });
  assert.equal(result.status, "paid");
  assert.equal(result.paymentReference, "BANK-REF-2026-01");
  assert.ok(queries.some((q) => q.sql.includes("SET status='settled'")));
  assert.ok(queries.some((q) => q.sql.includes("SET status='paid'")));
  assert.ok(queries.some((q) => q.sql === "COMMIT"));
});


test("settlement approver cannot also record the external payment", async () => {
  const { service, queries } = transactionService((sql) => {
    if (sql.includes("SELECT id, prepared_by, approved_by, status")) return {
      rows: [{ id: batchId, prepared_by: "maker", approved_by: "reviewer", status: "approved" }],
    };
    return {};
  });
  await assert.rejects(
    () => service.recordPayment({ id: "reviewer" }, batchId, { paymentReference: "BANK-REF-2026-02" }),
    /approver cannot record payment/,
  );
  assert.ok(queries.some((q) => q.sql === "ROLLBACK"));
  assert.ok(!queries.some((q) => q.sql.includes("UPDATE pandit_earning_entries")));
  assert.ok(!queries.some((q) => q.sql.includes("SET status='paid'")));
});

test("settlement checker audit detects every actor-pair violation in one read-only snapshot", async () => {
  const statements: string[] = [];
  const database = {
    async query(sql: string) {
      statements.push(sql);
      return {
        rows: [{
          duplicateActorCount: "3",
          items: [
            {
              id: batchId,
              batchNumber: "KPFJ-SET-001",
              status: "paid",
              createdAt: new Date("2026-01-01T00:00:00Z"),
              violationTypes: ["preparer_approver", "preparer_payment_recorder", "approver_payment_recorder"],
            },
            {
              id: "33333333-3333-4333-8333-333333333333",
              batchNumber: "KPFJ-SET-002",
              status: "paid",
              createdAt: new Date("2026-01-02T00:00:00Z"),
              violationTypes: ["preparer_payment_recorder"],
            },
          ],
          itemsTruncated: false,
        }],
        rowCount: 1,
      };
    },
  };
  const service = new PanditFinanceService(database as unknown as DatabaseService);
  const result = await service.auditSettlementCheckerSeparation();
  assert.equal(result.duplicateActorCount, 3);
  assert.equal(result.items.length, 2);
  assert.equal(result.itemsTruncated, false);
  assert.deepEqual(result.items[0].violationTypes, [
    "preparer_approver", "preparer_payment_recorder", "approver_payment_recorder",
  ]);
  assert.deepEqual(result.items[1].violationTypes, ["preparer_payment_recorder"]);
  assert.equal(statements.length, 1);
  assert.ok(statements[0].trimStart().startsWith("WITH"));
  assert.ok(statements[0].includes("prepared_by = approved_by"));
  assert.ok(statements[0].includes("prepared_by = paid_recorded_by"));
  assert.ok(statements[0].includes("approved_by = paid_recorded_by"));
  assert.ok(statements[0].includes("LIMIT 100"));
  assert.ok(!["INSERT", "UPDATE", "DELETE", "ALTER", "DROP", "TRUNCATE"].some((keyword) => new RegExp("\\b" + keyword + "\\b", "i").test(statements[0])));
});
