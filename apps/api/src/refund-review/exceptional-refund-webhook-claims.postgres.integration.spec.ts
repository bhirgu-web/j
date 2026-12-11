import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import test from "node:test";
import { Pool } from "pg";
import { ConflictException } from "@nestjs/common";
import { ExceptionalRefundExecutionService } from "./exceptional-refund-execution.service";
import { DatabaseService } from "../database/database.service";

// Uses an isolated PostgreSQL schema and real concurrent connections. No staging
// database or provider API is involved.
test("webhook event claims are exclusive and recoverable under PostgreSQL concurrency", {
  skip: process.env.CI !== "true" || !process.env.DATABASE_URL,
}, async () => {
  const connectionString = process.env.DATABASE_URL!;
  const adminPool = new Pool({
    connectionString,
    ssl: process.env.DATABASE_SSL === "false" ? false : undefined,
  });
  const schema = `kpf_webhook_claim_it_${randomBytes(6).toString("hex")}`;
  await adminPool.query(`CREATE SCHEMA "${schema}"`);
  const pool = new Pool({
    connectionString,
    ssl: process.env.DATABASE_SSL === "false" ? false : undefined,
    options: `-c search_path=${schema}`,
    max: 4,
  });

  try {
    await pool.query(`
      CREATE TABLE payment_webhook_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        provider text NOT NULL,
        provider_event_id text NOT NULL,
        payload_sha256 text NOT NULL,
        payload jsonb NOT NULL,
        processing_status text NOT NULL DEFAULT 'received'
          CHECK (processing_status IN ('received','processing','processed','failed','ignored')),
        processing_started_at timestamptz,
        processing_error_code text,
        processed_at timestamptz,
        UNIQUE (provider, provider_event_id)
      )
    `);

    const database = {
      query: (sql: string, values?: unknown[]) => pool.query(sql, values as never[] | undefined),
    } as unknown as DatabaseService;
    const service = new ExceptionalRefundExecutionService(database);
    const claim = (eventId: string, body: Buffer) =>
      (service as unknown as {
        claimWebhookEvent: (provider: "cashfree" | "razorpay", eventKey: string, rawBody: Buffer) =>
          Promise<{ id: string; claimed: boolean }>;
      }).claimWebhookEvent("cashfree", eventId, body);

    const concurrentBody = Buffer.from(JSON.stringify({ type: "REFUND_STATUS_WEBHOOK", data: { refund_id: "r-1" } }));
    const concurrent = await Promise.all([
      claim("concurrent-event", concurrentBody),
      claim("concurrent-event", concurrentBody),
    ]);
    assert.equal(concurrent.filter((result) => result.claimed).length, 1);
    assert.equal(concurrent[0].id, concurrent[1].id);

    await assert.rejects(
      () => claim("concurrent-event", Buffer.from(JSON.stringify({ type: "different-payload" }))),
      ConflictException,
    );

    const staleBody = Buffer.from(JSON.stringify({ event: "stale-reclaim" }));
    const stale = await claim("stale-event", staleBody);
    assert.equal(stale.claimed, true);
    await pool.query(
      "UPDATE payment_webhook_events SET processing_started_at = now() - interval '6 minutes' WHERE id = $1",
      [stale.id],
    );
    const reclaimed = await claim("stale-event", staleBody);
    assert.equal(reclaimed.id, stale.id);
    assert.equal(reclaimed.claimed, true);

    await pool.query(
      "UPDATE payment_webhook_events SET processing_status = 'processed', processed_at = now(), processing_started_at = NULL WHERE id = $1",
      [stale.id],
    );
    const processedDuplicate = await claim("stale-event", staleBody);
    assert.equal(processedDuplicate.claimed, false);

    const row = await pool.query(
      "SELECT payload_sha256 FROM payment_webhook_events WHERE provider_event_id = $1",
      ["concurrent-event"],
    );
    assert.equal(row.rows[0].payload_sha256, createHash("sha256").update(concurrentBody).digest("hex"));
  } finally {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  }
});
