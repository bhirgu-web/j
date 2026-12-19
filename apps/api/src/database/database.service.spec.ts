import assert from "node:assert/strict";
import { test } from "node:test";
import { createDatabasePoolConfig } from "./database.service";

test("pool config is absent without DATABASE_URL", () => {
  assert.equal(createDatabasePoolConfig({}), null);
  assert.equal(createDatabasePoolConfig({ DATABASE_URL: "   " }), null);
});

test("pool config applies bounded safe defaults", () => {
  const config = createDatabasePoolConfig({ DATABASE_URL: "postgres://example/db" });
  assert.ok(config);
  assert.equal(config.max, 5);
  assert.equal(config.connectionTimeoutMillis, 5000);
  assert.equal(config.idleTimeoutMillis, 30000);
  assert.equal(config.query_timeout, 5000);
  assert.equal(config.keepAlive, true);
});

test("pool config accepts valid explicit overrides", () => {
  const config = createDatabasePoolConfig({
    DATABASE_URL: "postgres://example/db",
    DB_POOL_MAX: "8",
    DB_CONNECTION_TIMEOUT_MS: "7000",
    DB_IDLE_TIMEOUT_MS: "60000",
    DB_QUERY_TIMEOUT_MS: "9000",
    DATABASE_SSL: "false",
  });
  assert.ok(config);
  assert.equal(config.max, 8);
  assert.equal(config.connectionTimeoutMillis, 7000);
  assert.equal(config.idleTimeoutMillis, 60000);
  assert.equal(config.query_timeout, 9000);
  assert.equal(config.ssl, false);
});

test("pool config rejects malformed and out-of-range settings", () => {
  for (const value of ["0", "-1", "1.5", "NaN", "21"]) {
    assert.throws(
      () => createDatabasePoolConfig({
        DATABASE_URL: "postgres://example/db",
        DB_POOL_MAX: value,
      }),
      /DB_POOL_MAX must be an integer/,
    );
  }
  assert.throws(
    () => createDatabasePoolConfig({
      DATABASE_URL: "postgres://example/db",
      DB_QUERY_TIMEOUT_MS: "500",
    }),
    /DB_QUERY_TIMEOUT_MS must be an integer/,
  );
});
