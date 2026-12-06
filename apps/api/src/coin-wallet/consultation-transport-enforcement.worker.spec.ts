import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationTransportEnforcementWorker } from "./consultation-transport-enforcement.worker";

const sessionId = "44444444-4444-4444-8444-444444444444";

function fixture(roomId: string | null) {
  const clientCalls: { sql: string; values: unknown[] }[] = [];
  const dbCalls: { sql: string; values: unknown[] }[] = [];
  const client = {
    async query(sql: string, values: unknown[] = []) {
      clientCalls.push({ sql, values });
      if (sql.includes("RETURNING e.id,e.session_id")) {
        return { rows: [{ id: "event-1", session_id: sessionId }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const db = {
    getPool: () => ({ connect: async () => client }),
    query: async (sql: string, values: unknown[] = []) => {
      dbCalls.push({ sql, values });
      if (sql.includes("SELECT provider_room_id")) {
        return { rows: [{ provider_room_id: roomId }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
  };
  return {
    worker: new ConsultationTransportEnforcementWorker(db as unknown as DatabaseService),
    clientCalls,
    dbCalls,
  };
}

function setConfig() {
  process.env.KPFJ_100MS_ACCESS_KEY = "test-access-key";
  process.env.KPFJ_100MS_APP_SECRET = "test-app-secret";
}

test("balance exhaustion ends and locks a provisioned 100ms room", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  let requestUrl = "";
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requestUrl = String(input);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  try {
    const f = fixture("provider-room-1");
    const result = await f.worker.processPendingStops();
    assert.deepEqual(result, { claimed: 1, delivered: 1, failed: 0 });
    assert.match(requestUrl, /active-rooms\/provider-room-1\/end-room$/);
    assert.equal(requestBody?.lock, true);
    assert.ok(f.dbCalls.some((call) => call.sql.includes("delivery_status='delivered'")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("an already inactive 100ms room (404) is reconciled as delivered", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response("not found", { status: 404 })) as typeof fetch;
  try {
    const f = fixture("provider-room-1");
    const result = await f.worker.processPendingStops();
    assert.equal(result.delivered, 1);
    assert.equal(result.failed, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("text-only or never-provisioned session is acknowledged without provider request", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = (async () => { called = true; return new Response("{}", { status: 200 }); }) as typeof fetch;
  try {
    const f = fixture(null);
    const result = await f.worker.processPendingStops();
    assert.equal(result.delivered, 1);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("provider failure marks event failed for retry", async () => {
  setConfig();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response("provider error", { status: 503 })) as typeof fetch;
  try {
    const f = fixture("provider-room-1");
    const result = await f.worker.processPendingStops();
    assert.equal(result.failed, 1);
    assert.ok(f.dbCalls.some((call) => call.sql.includes("delivery_status='failed'") && call.sql.includes("next_attempt_at")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
