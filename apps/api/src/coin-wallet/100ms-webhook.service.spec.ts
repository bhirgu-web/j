import { strict as assert } from "node:assert";
import { test } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { OneHundredMsWebhookService } from "./100ms-webhook.service";

const roomId = "room-100ms-1";
const sessionId = "55555555-5555-4555-8555-555555555555";
const bookingId = "11111111-1111-4111-8111-111111111111";
const event = (type: string, id = "event-1", data: Record<string, unknown> = { room_id: roomId, session_id: "provider-session-1" }) =>
  Buffer.from(JSON.stringify({ version: "2.0", id, type, data }));

function fixture(options: { duplicate?: boolean; sessionFound?: boolean } = {}) {
  const calls: { sql: string; values: unknown[] }[] = [];
  const client = {
    async query(sql: string, values: unknown[] = []) {
      calls.push({ sql, values });
      if (sql.includes("INSERT INTO consultation_100ms_webhook_events")) {
        return { rows: options.duplicate ? [] : [{ id: "event-row-1" }], rowCount: options.duplicate ? 0 : 1 };
      }
      if (sql.includes("SELECT s.id,s.booking_id") && sql.includes("FOR UPDATE OF b,s")) {
        return { rows: [{ id: sessionId, booking_id: bookingId }], rowCount: 1 };
      }
      if (sql.includes("SELECT id FROM consultation_coin_sessions")) {
        return { rows: options.sessionFound === false ? [] : [{ id: sessionId }], rowCount: options.sessionFound === false ? 0 : 1 };
      }
      if (sql.includes("UPDATE consultation_coin_sessions") && sql.includes("SET status='ended'")) {
        return { rows: [{ id: sessionId, booking_id: bookingId }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const db = { getPool: () => ({ connect: async () => client }) };
  return { service: new OneHundredMsWebhookService(db as unknown as DatabaseService), calls };
}

test("rejects missing or incorrect provider secret before database access", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture();
  await assert.rejects(
    () => f.service.receive({ rawBody: event("session.close.success"), secretHeader: "wrong" }),
    UnauthorizedException,
  );
  assert.equal(f.calls.length, 0);
});

test("records peer leave without ending the consultation", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture();
  const result = await f.service.receive({
    rawBody: event("peer.leave.success", "event-peer-left", { room_id: roomId, peer_id: "peer-1" }),
    secretHeader: "test-secret",
  });
  assert.equal(result.duplicate, false);
  assert.ok(f.calls.some((call) => call.sql.includes("presence_status='left'")));
  assert.ok(!f.calls.some((call) => call.sql.includes("UPDATE consultation_coin_sessions")));
  assert.ok(f.calls.some((call) => call.sql === "COMMIT"));
});

test("session close ends only the matching active session and booking", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture();
  await f.service.receive({
    rawBody: event("session.close.success", "event-session-closed"),
    secretHeader: "test-secret",
  });
  assert.ok(f.calls.some((call) => call.sql.includes("provider_room_id=$1") && call.sql.includes("status='active'")));
  const closeSql = f.calls.find((call) => call.sql.includes("RETURNING id,booking_id"))?.sql ?? "";
  assert.ok(!closeSql.includes("technical_failure"), "a normal provider close must not be mislabeled as a technical failure");
  const closeLocks = f.calls.find((call) => call.sql.includes("FOR UPDATE OF b,s"))?.sql ?? "";
  assert.ok(closeLocks.includes("JOIN bookings b"));
  assert.ok(closeLocks.includes("ORDER BY b.id,s.id"));
  assert.ok(closeLocks.indexOf("ORDER BY b.id,s.id") < closeLocks.indexOf("FOR UPDATE OF b,s"));
  assert.ok(f.calls.some((call) => call.sql.includes("UPDATE consultation_coin_sessions SET status='ended'")));
  assert.ok(f.calls.some((call) => call.sql.includes("UPDATE bookings SET status='completed'")));
  assert.ok(f.calls.some((call) => call.sql.includes("UPDATE consultation_100ms_participants")));
});

test("duplicate provider event is acknowledged without applying state changes twice", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture({ duplicate: true });
  const result = await f.service.receive({
    rawBody: event("session.close.success", "event-duplicate"),
    secretHeader: "test-secret",
  });
  assert.equal(result.duplicate, true);
  assert.equal(f.calls.filter((call) => call.sql.includes("UPDATE consultation_coin_sessions")).length, 0);
});

test("malformed JSON and oversized payloads are rejected", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture();
  await assert.rejects(() => f.service.receive({ rawBody: Buffer.from("{"), secretHeader: "test-secret" }));
  await assert.rejects(() => f.service.receive({ rawBody: Buffer.alloc(256 * 1024 + 1), secretHeader: "test-secret" }));
});
