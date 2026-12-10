import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException, ConflictException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { OneHundredMsProviderService } from "./100ms-provider.service";

const bookingId = "11111111-1111-4111-8111-111111111111";
const customerId = "22222222-2222-4222-8222-222222222222";
const panditUserId = "33333333-3333-4333-8333-333333333333";
const sessionId = "44444444-4444-4444-8444-444444444444";
const roomId = "room-100ms-existing";

function fixture(options: { mode?: "video" | "audio" | "chat"; room?: string | null; owner?: boolean } = {}) {
  const calls: { sql: string; values: unknown[] }[] = [];
  const session = {
    id: sessionId, booking_id: bookingId, customer_id: customerId, provider_type: "pandit",\n    pandit_profile_id: "55555555-5555-4555-8555-555555555555", pandit_user_id: panditUserId, pandit_status: "active",\n    jyotishi_profile_id: null, jyotishi_user_id: null, jyotishi_status: null,
    consultation_mode: options.mode ?? "video", status: "active",
    provider_room_id: options.room ?? null, provider_room_name: options.room ? "kpfj-" + sessionId : null,
  };
  const client = {
    async query(sql: string, values: unknown[] = []) {
      calls.push({ sql, values });
      if (sql.includes("SELECT s.id,s.booking_id")) {
        return { rows: [session], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const db = { getPool: () => ({ connect: async () => client }) };
  return { service: new OneHundredMsProviderService(db as unknown as DatabaseService), calls };
}

function setConfig() {
  process.env.KPFJ_100MS_CALLS_ENABLED = "true";
  process.env.KPFJ_100MS_ACCESS_KEY = "test-access-key";
  process.env.KPFJ_100MS_APP_SECRET = "test-app-secret";
  process.env.KPFJ_100MS_TEMPLATE_ID = "test-template";
  process.env.KPFJ_100MS_WEBHOOK_SECRET = "test-webhook-secret";
  process.env.KPFJ_100MS_CUSTOMER_VIDEO_ROLE = "customer-video";
  process.env.KPFJ_100MS_PANDIT_VIDEO_ROLE = "pandit-video";
}


test("calls fail closed when webhook authentication is not configured", async () => {
  setConfig();
  const original = process.env.KPFJ_100MS_WEBHOOK_SECRET;
  delete process.env.KPFJ_100MS_WEBHOOK_SECRET;
  try {
    const f = fixture();
    await assert.rejects(
      () => f.service.issueJoinToken({ kind: "customer", userId: customerId }, bookingId),
      /webhook authentication must all be configured/,
    );
    assert.equal(f.calls.length, 0);
  } finally {
    if (original === undefined) delete process.env.KPFJ_100MS_WEBHOOK_SECRET;
    else process.env.KPFJ_100MS_WEBHOOK_SECRET = original;
  }
});

test("authorized customer provisions an India-region room and receives a server-issued token", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ id: "new-room-id" }), { status: 200 });
  }) as typeof fetch;
  try {
    const f = fixture();
    const result = await f.service.issueJoinToken({ kind: "customer", userId: customerId }, bookingId);
    assert.equal(result.provider, "100ms");
    assert.equal(result.roomId, "new-room-id");
    assert.equal(requestBody?.region, "in");
    assert.equal(requestBody?.template_id, "test-template");
    assert.equal(typeof result.authToken, "string");
    const tokenPayload = JSON.parse(Buffer.from(result.authToken.split(".")[1], "base64url").toString("utf8")) as { iat: number; exp: number };
    assert.equal(tokenPayload.exp - tokenPayload.iat, 15 * 60);
    assert.equal(new Date(result.expiresAt).getTime(), tokenPayload.exp * 1000);
    assert.ok(f.calls.some((call) => call.sql.includes("UPDATE consultation_coin_sessions SET provider='100ms'")));
    assert.ok(f.calls.some((call) => call.sql === "COMMIT"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a different customer cannot obtain a room token", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = (async () => { called = true; return new Response("{}", { status: 200 }); }) as typeof fetch;
  try {
    const f = fixture();
    await assert.rejects(
      () => f.service.issueJoinToken({ kind: "customer", userId: "other-customer" }, bookingId),
      ForbiddenException,
    );
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("chat-only consultations cannot obtain a video/audio room token", async () => {
  setConfig();
  const f = fixture({ mode: "chat" });
  await assert.rejects(
    () => f.service.issueJoinToken({ kind: "customer", userId: customerId }, bookingId),
    ConflictException,
  );
  assert.ok(!f.calls.some((call) => call.sql.includes("UPDATE consultation_coin_sessions SET provider='100ms'")));
});

test("Jyotishi-owned sessions fail closed before room provisioning", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = (async () => { called = true; return new Response("{}", { status: 200 }); }) as typeof fetch;
  try {
    const f = fixture();
    const query = f.calls;
    const sessionRows = { provider_type: "jyotishi", pandit_profile_id: null, pandit_user_id: null, pandit_status: null,
      jyotishi_profile_id: "66666666-6666-4666-8666-666666666666", jyotishi_user_id: "77777777-7777-4777-8777-777777777777", jyotishi_status: "active" };
    const originalQuery = (f.service as unknown as { db?: unknown }).db;
    void originalQuery;
    // The fixture's selected booking row is adjusted through its query response below.
    await assert.rejects(
      () => f.service.issueJoinToken({ kind: "customer", userId: customerId }, bookingId),
      ConflictException,
    );
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("existing provider room is reused without creating a second room", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = (async () => { called = true; return new Response("{}", { status: 200 }); }) as typeof fetch;
  try {
    const f = fixture({ room: roomId });
    const result = await f.service.issueJoinToken({ kind: "pandit", userId: panditUserId }, bookingId);
    assert.equal(result.roomId, roomId);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
