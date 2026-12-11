import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ProfessionalSettlementService } from "./professional-settlement.service";

const panditProfile = "11111111-1111-4111-8111-111111111111";
const jyotishiProfile = "22222222-2222-4222-8222-222222222222";
const earningA = "33333333-3333-4333-8333-333333333333";
const earningB = "44444444-4444-4444-8444-444444444444";
const batchId = "55555555-5555-4555-8555-555555555555";

type Row = Record<string, any>;
function fixture(handler: (sql: string, values: unknown[]) => Row[] = () => []) {
  const statements: { sql: string; values: unknown[] }[] = [];
  const db = {
    getPool() {
      return { connect: async () => ({
        async query(sql: string, values: unknown[] = []) {
          statements.push({ sql, values });
          if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [], rowCount: 0 };
          const rows = handler(sql, values);
          return { rows, rowCount: rows.length };
        },
        release() {},
      }) };
    },
  };
  return { service: new ProfessionalSettlementService(db as unknown as DatabaseService), statements };
}
const eligible = (id: string, providerType = "pandit", profile = panditProfile, amount = "250") => ({
  id, provider_type: providerType,
  pandit_profile_id: providerType === "pandit" ? profile : null,
  jyotishi_profile_id: providerType === "jyotishi" ? profile : null,
  professional_amount_paise: amount, status: "eligible",
});

test("creates a provider-neutral draft with exact provider identity and full earning amounts", async () => {
  const { service, statements } = fixture((sql) => sql.includes("FROM professional_earning_entries") ? [
    eligible(earningA), eligible(earningB, "pandit", panditProfile, "350"),
  ] : []);
  const result = await service.createDraft({ id: "maker" }, {
    providerType: "pandit", professionalProfileId: panditProfile, earningEntryIds: [earningA, earningB],
  });
  assert.equal(result.providerType, "pandit");
  assert.equal(result.amountPaise, "600");
  assert.equal(result.status, "draft");
  const insert = statements.find((s) => s.sql.includes("INSERT INTO professional_settlement_batches"));
  assert.ok(insert);
  assert.deepEqual(insert.values.slice(2, 5), ["pandit", panditProfile, null]);
  assert.equal(statements.filter((s) => s.sql.includes("INSERT INTO professional_settlement_lines")).length, 2);
  assert.ok(statements.some((s) => s.sql === "COMMIT"));
});

test("supports Jyotishi identity without populating Pandit profile fields", async () => {
  const { service, statements } = fixture((sql) => sql.includes("FROM professional_earning_entries")
    ? [eligible(earningA, "jyotishi", jyotishiProfile, "900")] : []);
  const result = await service.createDraft({ id: "maker" }, {
    providerType: "jyotishi", professionalProfileId: jyotishiProfile, earningEntryIds: [earningA],
  });
  assert.equal(result.providerType, "jyotishi");
  const insert = statements.find((s) => s.sql.includes("INSERT INTO professional_settlement_batches"));
  assert.deepEqual(insert?.values.slice(2, 5), ["jyotishi", null, jyotishiProfile]);
});

test("rejects mixed providers, wrong profile, unvalued or ineligible earnings", async () => {
  const mixed = fixture((sql) => sql.includes("FROM professional_earning_entries")
    ? [eligible(earningA), eligible(earningB, "jyotishi", jyotishiProfile)] : []);
  await assert.rejects(() => mixed.service.createDraft({ id: "maker" }, {
    providerType: "pandit", professionalProfileId: panditProfile, earningEntryIds: [earningA, earningB],
  }), /eligible, fully valued, unsettled/);
  assert.ok(mixed.statements.some((s) => s.sql === "ROLLBACK"));

  const held = fixture((sql) => sql.includes("FROM professional_earning_entries")
    ? [{ ...eligible(earningA), status: "held" }] : []);
  await assert.rejects(() => held.service.createDraft({ id: "maker" }, {
    providerType: "pandit", professionalProfileId: panditProfile, earningEntryIds: [earningA],
  }), /eligible, fully valued, unsettled/);
});

test("validates provider, profile and unique earning IDs before opening transaction", async () => {
  const { service, statements } = fixture();
  await assert.rejects(() => service.createDraft({ id: "maker" }, {
    providerType: "other", professionalProfileId: panditProfile, earningEntryIds: [earningA],
  }), /valid providerType/);
  await assert.rejects(() => service.createDraft({ id: "maker" }, {
    providerType: "pandit", professionalProfileId: "bad-id", earningEntryIds: [earningA],
  }), /valid professionalProfileId/);
  await assert.rejects(() => service.createDraft({ id: "maker" }, {
    providerType: "pandit", professionalProfileId: panditProfile, earningEntryIds: [earningA, earningA],
  }), /unique earningEntryIds/);
  assert.equal(statements.length, 0);
});

test("only the preparer can submit a draft and all active lines are revalidated", async () => {
  const { service, statements } = fixture((sql) => {
    if (sql.includes("SELECT id,prepared_by,status,batch_number,amount_paise")) {
      return [{ id: batchId, prepared_by: "maker", status: "draft", batch_number: "B-1", amount_paise: "250" }];
    }
    if (sql.includes("SELECT e.id,e.status,e.professional_amount_paise")) {
      return [{ id: earningA, status: "eligible", professional_amount_paise: "250", amount_paise: "250" }];
    }
    return [];
  });
  const result = await service.submitDraft({ id: "maker" }, batchId);
  assert.equal(result.status, "pending_review");
  assert.ok(statements.some((s) => s.sql.includes("FOR UPDATE OF e")));
  assert.ok(statements.some((s) => s.sql.includes("SET status='pending_review'")));
  assert.ok(statements.some((s) => s.sql === "COMMIT"));
});

test("submission fails closed when an earning is no longer eligible", async () => {
  const { service, statements } = fixture((sql) => {
    if (sql.includes("SELECT id,prepared_by,status,batch_number,amount_paise")) {
      return [{ id: batchId, prepared_by: "maker", status: "draft", amount_paise: "250" }];
    }
    if (sql.includes("SELECT e.id,e.status,e.professional_amount_paise")) {
      return [{ id: earningA, status: "held", professional_amount_paise: "250", amount_paise: "250" }];
    }
    return [];
  });
  await assert.rejects(() => service.submitDraft({ id: "maker" }, batchId), /no longer eligible, valued/);
  assert.ok(statements.some((s) => s.sql === "ROLLBACK"));
  assert.ok(!statements.some((s) => s.sql.includes("SET status='pending_review'")));
});

test("preparer cannot approve their own settlement", async () => {
  const { service, statements } = fixture((sql) => sql.includes("SELECT id,prepared_by,status,amount_paise FROM professional_settlement_batches")
    ? [{ id: batchId, prepared_by: "maker", status: "pending_review", amount_paise: "600" }] : []);
  await assert.rejects(() => service.review({ id: "maker" }, batchId, "approve", "Checked"),
    /cannot approve their own settlement/);
  assert.ok(statements.some((s) => s.sql === "ROLLBACK"));
  assert.ok(!statements.some((s) => s.sql.includes("UPDATE professional_settlement_batches")));
});

test("approval requires every reserved earning to remain eligible and valued", async () => {
  const { service, statements } = fixture((sql) => {
    if (sql.includes("SELECT id,prepared_by,status,amount_paise FROM professional_settlement_batches")) {
      return [{ id: batchId, prepared_by: "maker", status: "pending_review", amount_paise: "600" }];
    }
    if (sql.includes("SELECT e.id,e.status,e.professional_amount_paise")) {
      return [
        { id: earningA, status: "eligible", professional_amount_paise: "250", amount_paise: "250" },
        { id: earningB, status: "held", professional_amount_paise: "350", amount_paise: "350" },
      ];
    }
    return [];
  });
  await assert.rejects(() => service.review({ id: "reviewer" }, batchId, "approve", "Checked"), /no longer eligible/);
  assert.ok(statements.some((s) => s.sql === "ROLLBACK"));
  assert.ok(!statements.some((s) => s.sql.includes("SET status=$2,approved_by")));
});

test("rejection releases active reservations and records the reason", async () => {
  const { service, statements } = fixture((sql) => {
    if (sql.includes("SELECT id,prepared_by,status,amount_paise FROM professional_settlement_batches")) {
      return [{ id: batchId, prepared_by: "maker", status: "pending_review", amount_paise: "250" }];
    }
    if (sql.includes("SELECT e.id,e.status,e.professional_amount_paise")) {
      return [{ id: earningA, status: "eligible", professional_amount_paise: "250", amount_paise: "250" }];
    }
    return [];
  });
  const result = await service.review({ id: "reviewer" }, batchId, "reject", "Documents incomplete");
  assert.equal(result.status, "rejected");
  assert.ok(statements.some((s) => s.sql.includes("SET released_at=now()")));
  assert.ok(statements.some((s) => s.values[1] === "professional_settlement.rejected"));
  assert.ok(statements.some((s) => s.sql === "COMMIT"));
});

test("payment cannot be recorded by the preparer or approver", async () => {
  for (const actorId of ["maker", "approver"]) {
    const { service, statements } = fixture((sql) => sql.includes("SELECT id,prepared_by,approved_by,status")
      ? [{ id: batchId, prepared_by: "maker", approved_by: "approver", status: "approved", amount_paise: "600" }] : []);
    await assert.rejects(() => service.recordPayment({ id: actorId }, batchId, { paymentReference: "UTR-123" }),
      /cannot record payment/);
    assert.ok(statements.some((s) => s.sql === "ROLLBACK"));
    assert.ok(!statements.some((s) => s.sql.includes("UPDATE professional_earning_entries")));
  }
});

test("payment atomically settles all earnings and marks the batch paid", async () => {
  const { service, statements } = fixture((sql) => {
    if (sql.includes("SELECT id,prepared_by,approved_by,status")) {
      return [{ id: batchId, prepared_by: "maker", approved_by: "reviewer", status: "approved", amount_paise: "600" }];
    }
    if (sql.includes("SELECT earning_entry_id,amount_paise FROM professional_settlement_lines")) {
      return [{ earning_entry_id: earningA, amount_paise: "250" }, { earning_entry_id: earningB, amount_paise: "350" }];
    }
    if (sql.includes("UPDATE professional_earning_entries")) return [{ id: earningA }, { id: earningB }];
    return [];
  });
  const result = await service.recordPayment({ id: "payment-operator" }, batchId, { paymentReference: "UTR-2026-001" });
  assert.equal(result.status, "paid");
  assert.equal(result.paymentReference, "UTR-2026-001");
  assert.ok(statements.some((s) => s.sql.includes("SET status='settled'")));
  assert.ok(statements.some((s) => s.sql.includes("SET status='paid'")));
  assert.ok(statements.some((s) => s.sql.includes("professional_settlement.paid")));
  assert.ok(statements.some((s) => s.sql === "COMMIT"));
});


test("concurrent reservation uniqueness conflicts roll back the entire draft", async () => {
  const statements: { sql: string; values: unknown[] }[] = [];
  const db = {
    getPool() {
      return { connect: async () => ({
        async query(sql: string, values: unknown[] = []) {
          statements.push({ sql, values });
          if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [], rowCount: 0 };
          if (sql.includes("FROM professional_earning_entries")) return { rows: [eligible(earningA)], rowCount: 1 };
          if (sql.includes("INSERT INTO professional_settlement_lines")) throw Object.assign(new Error("unique reservation"), { code: "23505" });
          return { rows: [], rowCount: 0 };
        },
        release() {},
      }) };
    },
  };
  const service = new ProfessionalSettlementService(db as unknown as DatabaseService);
  await assert.rejects(() => service.createDraft({ id: "maker" }, {
    providerType: "pandit", professionalProfileId: panditProfile, earningEntryIds: [earningA],
  }), /already reserved/);
  assert.ok(statements.some(s => s.sql === "ROLLBACK"));
  assert.ok(!statements.some(s => s.sql === "COMMIT"));
});

test("payment rolls back if every reserved earning cannot transition to settled", async () => {
  const { service, statements } = fixture((sql) => {
    if (sql.includes("SELECT id,prepared_by,approved_by,status")) {
      return [{ id: batchId, prepared_by: "maker", approved_by: "reviewer", status: "approved", amount_paise: "600" }];
    }
    if (sql.includes("SELECT earning_entry_id,amount_paise FROM professional_settlement_lines")) {
      return [{ earning_entry_id: earningA, amount_paise: "250" }, { earning_entry_id: earningB, amount_paise: "350" }];
    }
    if (sql.includes("UPDATE professional_earning_entries")) return [{ id: earningA }];
    return [];
  });
  await assert.rejects(() => service.recordPayment({ id: "payment-operator" }, batchId, { paymentReference: "UTR-FAIL" }),
    /no longer eligible/);
  assert.ok(statements.some(s => s.sql === "ROLLBACK"));
  assert.ok(!statements.some(s => s.sql.includes("SET status='paid'")));
});

test("invalid settlement IDs, decisions, reasons, references and dates fail before mutation", async () => {
  const { service, statements } = fixture();
  await assert.rejects(() => service.submitDraft({ id: "maker" }, "bad-id"), /Invalid settlement ID/);
  await assert.rejects(() => service.review({ id: "reviewer" }, batchId, "pay", "Valid reason"), /Decision must be approve or reject/);
  await assert.rejects(() => service.review({ id: "reviewer" }, batchId, "reject", " "), /review reason/);
  await assert.rejects(() => service.recordPayment({ id: "operator" }, batchId, { paymentReference: "bad\nreference" }), /valid external payment reference/);
  await assert.rejects(() => service.recordPayment({ id: "operator" }, batchId, { paymentReference: "UTR-1", paidAt: "not-a-date" }), /Invalid payment date/);
  assert.equal(statements.length, 0);
});
