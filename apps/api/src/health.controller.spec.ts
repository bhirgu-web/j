import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpException } from "@nestjs/common";
import { DatabaseService } from "./database/database.service";
import { HealthController } from "./health.controller";

function controllerWith(database: {
  configured: boolean;
  checkConnection: () => Promise<boolean>;
}) {
  return new HealthController(database as unknown as DatabaseService);
}

test("readiness returns 503 when database is not configured", async () => {
  const controller = controllerWith({
    configured: false,
    checkConnection: async () => {
      assert.fail("database check must not run when database is unconfigured");
    },
  });

  await assert.rejects(
    controller.getReadiness(),
    (error: unknown) =>
      error instanceof HttpException &&
      error.getStatus() === 503 &&
      JSON.stringify(error.getResponse()).includes("database_not_configured"),
  );
});

test("readiness returns 503 when database connection check fails", async () => {
  const controller = controllerWith({
    configured: true,
    checkConnection: async () => false,
  });

  await assert.rejects(
    controller.getReadiness(),
    (error: unknown) =>
      error instanceof HttpException &&
      error.getStatus() === 503 &&
      JSON.stringify(error.getResponse()).includes("database_unavailable"),
  );
});

test("readiness reports ready only after database connection succeeds", async () => {
  let checks = 0;
  const controller = controllerWith({
    configured: true,
    checkConnection: async () => {
      checks += 1;
      return true;
    },
  });

  assert.deepEqual(await controller.getReadiness(), {
    status: "ready",
    database: "connected",
  });
  assert.equal(checks, 1);
});

test("liveness does not depend on database configuration", () => {
  const controller = controllerWith({
    configured: false,
    checkConnection: async () => false,
  });

  const result = controller.getLiveness();
  assert.equal(result.status, "ok");
  assert.equal(result.service, "karma-phal-jyotish-api");
  assert.ok(Number.isFinite(Date.parse(result.timestamp)));
});
