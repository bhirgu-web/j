import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException, BadRequestException } from "@nestjs/common";
import { PanchangObservanceCatalogueService } from "./panchang-observance-catalogue.service";
import { PanchangObservanceEntry } from "./panchang-observance.registry";

const entry: PanchangObservanceEntry = {
  observanceId: "ekadashi", version: "1.0.0", nameEn: "Ekadashi", nameHi: "एकादशी",
  profileKind: "local_location", regionCodes: ["IN-RJ"],
  rule: { kind: "panchang_limb", limb: "tithi", index: 11, paksha: "shukla", observanceMoment: "sunrise" },
  releaseStatus: "research_only", sourceReferenceIds: [], reviewerId: null, reviewedAtUtc: null,
  limitations: ["Research-only; not a verified calendar rule."],
};

test("creates a version using parameterized SQL and persists the actor", async () => {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const db = { query: async (sql: string, values: unknown[]) => { calls.push({ sql, values }); return { rows: [], rowCount: 1 }; } };
  const service = new PanchangObservanceCatalogueService(db as never);
  const result = await service.create(entry, "admin-1");
  assert.equal(result.observanceId, "ekadashi");
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /INSERT INTO panchang_observance_catalogue/);
  assert.equal(calls[0].values[0], "ekadashi");
  assert.equal(calls[0].values[7], "admin-1");
});

test("does not allow public creation to bypass review and approval workflow", async () => {
  let called = false;
  const db = { query: async () => { called = true; return { rows: [] }; } };
  const service = new PanchangObservanceCatalogueService(db as never);
  await assert.rejects(() => service.create({
    ...entry, releaseStatus: "approved", sourceReferenceIds: ["source-1"],
    reviewerId: "reviewer-1", reviewedAtUtc: "2026-01-01T00:00:00.000Z",
  }, "admin-1"), BadRequestException);
  await assert.rejects(() => service.create({
    ...entry, releaseStatus: "practitioner_review",
  }, "admin-1"), BadRequestException);
  assert.equal(called, false);
});

test("maps duplicate observance versions to a conflict response", async () => {
  const db = { query: async () => { throw { code: "23505" }; } };
  const service = new PanchangObservanceCatalogueService(db as never);
  await assert.rejects(() => service.create(entry, "admin-1"), ConflictException);
});

test("lists entries with parameterized profile and region filters", async () => {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const db = { query: async (sql: string, values: unknown[]) => { calls.push({ sql, values }); return { rows: [{ entry }] }; } };
  const service = new PanchangObservanceCatalogueService(db as never);
  const result = await service.list({ profileKind: "local_location", regionCode: "IN-RJ" });
  assert.equal(result.length, 1);
  assert.deepEqual(calls[0].values, ["local_location", "IN-RJ"]);
});

test("rejects unsupported catalogue filters before querying", async () => {
  let called = false;
  const db = { query: async () => { called = true; return { rows: [] }; } };
  const service = new PanchangObservanceCatalogueService(db as never);
  await assert.rejects(() => service.list({ profileKind: "unknown" }), BadRequestException);
  assert.equal(called, false);
});

test("returns not found for an unknown immutable version", async () => {
  const db = { query: async () => ({ rows: [] }) };
  const service = new PanchangObservanceCatalogueService(db as never);
  await assert.rejects(() => service.get("ekadashi", "9.9.9"));
});
