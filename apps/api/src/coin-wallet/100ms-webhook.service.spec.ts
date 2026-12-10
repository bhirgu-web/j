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

function fixture(options: { duplicate?: boolean; sessionFound?: boolean; providerType?: "pandit" | "jyotishi"; providerSessionId?: string | null } = {}) {
  const calls: { sql: string; values: unknown[] }[] = [];
  let boundProviderSessionId = options.providerSessionId === undefined ? "provider-session-1" : options.providerSessionId;
  const client = {
    async query(sql: string, values: unknown[] = []) {
      calls.push({ sql, values });
      if (sql.includes("INSERT INTO consultation_100ms_webhook_events")) {
        return { rows: options.duplicate ? [] : [{ id: "event-row-1" }], rowCount: options.duplicate ? 0 : 1 };
      }
      if (sql.includes("UPDATE consultation_coin_sessions s") && sql.includes("provider_session_id IS NULL")) {
        if (values[0] === roomId && boundProviderSessionId === null) boundProviderSessionId = String(values[1]);
        return { rows: [], rowCount: boundProviderSessionId === values[1] ? 1 : 0 };
      }
      if (sql.includes("SELECT s.id,b.id AS booking_id,b.provider_type")) {
        // Simulate the database's exact room + persisted provider-session predicate.
        if (values[0] !== roomId || values[1] !== boundProviderSessionId) {
          return { rows: [], rowCount: 0 };
        }
        const isJyotishi=options.providerType==="jyotishi";
        const rows=options.sessionFound===false?[]:[{
          id:sessionId,booking_id:bookingId,provider_type:options.providerType??"pandit",
          pandit_profile_id:isJyotishi?null:"55555555-5555-4555-8555-555555555555",
          pandit_user_id:isJyotishi?null:"33333333-3333-4333-8333-333333333333",pandit_status:isJyotishi?null:"active",
          jyotishi_profile_id:isJyotishi?"66666666-6666-4666-8666-666666666666":null,
          jyotishi_user_id:isJyotishi?"77777777-7777-4777-8777-777777777777":null,jyotishi_status:isJyotishi?"active":null,
        }];
        return {rows,rowCount:rows.length};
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
    rawBody: event("peer.leave.success", "event-peer-left", { room_id: roomId, session_id: "provider-session-1", peer_id: "peer-1" }),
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
  assert.ok(f.calls.some((call) => call.sql.includes("UPDATE bookings SET status='completed'")));
  assert.ok(f.calls.some((call) => call.sql.includes("UPDATE consultation_100ms_participants")));
});

test("Jyotishi room events do not mutate Pandit-only participant or booking state",async()=>{
  process.env.KPFJ_100MS_WEBHOOK_SECRET="test-secret";
  const f=fixture({providerType:"jyotishi"});
  await f.service.receive({
    rawBody:event("peer.join.success","event-jyotishi-peer",{room_id:roomId,peer_id:"peer-jyotishi"}),
    secretHeader:"test-secret",
  });
  assert.ok(!f.calls.some(call=>call.sql.includes("INSERT INTO consultation_100ms_participants")));
  const g=fixture({providerType:"jyotishi"});
  await g.service.receive({
    rawBody:event("session.close.success","event-jyotishi-close"),
    secretHeader:"test-secret",
  });
  assert.ok(!g.calls.some(call=>call.sql.includes("UPDATE bookings SET status='completed'")));
  assert.ok(!g.calls.some(call=>call.sql.includes("SET status='ended'")));
});


test("session.open.success binds the runtime session before peer and close events are applied", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture({ providerSessionId: null });
  await f.service.receive({
    rawBody: event("session.open.success", "event-session-open", {
      room_id: roomId, session_id: "provider-session-1",
    }),
    secretHeader: "test-secret",
  });
  const bind = f.calls.find((call) => call.sql.includes("provider_session_id IS NULL"));
  assert.deepEqual(bind?.values, [roomId, "provider-session-1"]);
  await f.service.receive({
    rawBody: event("session.close.success", "event-session-close-after-open", {
      room_id: roomId, session_id: "provider-session-1",
    }),
    secretHeader: "test-secret",
  });
  assert.ok(f.calls.some((call) => call.sql.includes("SET status='ended'")));
});

test("a delayed session-open event cannot replace an existing provider-session binding", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture({ providerSessionId: "current-provider-session" });
  await f.service.receive({
    rawBody: event("session.open.success", "event-stale-session-open", {
      room_id: roomId, session_id: "old-provider-session",
    }),
    secretHeader: "test-secret",
  });
  assert.ok(f.calls.some((call) => call.sql.includes("provider_session_id IS NULL")));
  assert.ok(!f.calls.some((call) => call.sql.includes("SET status='ended'")));
});

test("webhook state changes require an exact room and provider-session binding", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const peer = fixture();
  await peer.service.receive({
    rawBody: event("peer.join.success", "event-wrong-peer-session", {
      room_id: roomId, session_id: "different-provider-session", peer_id: "peer-wrong-session",
    }),
    secretHeader: "test-secret",
  });
  assert.ok(!peer.calls.some((call) => call.sql.includes("INSERT INTO consultation_100ms_participants")));
  const peerLookup = peer.calls.find((call) => call.sql.includes("provider_session_id=$2"));
  assert.deepEqual(peerLookup?.values, [roomId, "different-provider-session"]);

  const close = fixture();
  await close.service.receive({
    rawBody: event("session.close.success", "event-wrong-close-session", {
      room_id: roomId, session_id: "different-provider-session",
    }),
    secretHeader: "test-secret",
  });
  assert.ok(!close.calls.some((call) => call.sql.includes("SET status='ended'")));
  assert.ok(!close.calls.some((call) => call.sql.includes("UPDATE bookings SET status='completed'")));
  const closeLookup = close.calls.find((call) => call.sql.includes("provider_session_id=$2"));
  assert.deepEqual(closeLookup?.values, [roomId, "different-provider-session"]);
});

test("events without a provider session ID are recorded but cannot mutate consultation state", async () => {
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-secret";
  const f = fixture();
  await f.service.receive({
    rawBody: event("session.close.success", "event-missing-session-id", { room_id: roomId }),
    secretHeader: "test-secret",
  });
  assert.ok(!f.calls.some((call) => call.sql.includes("SET status='ended'")));
  assert.ok(f.calls.some((call) => call.sql === "COMMIT"));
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
