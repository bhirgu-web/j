import { strict as assert } from "node:assert";
import { test } from "node:test";
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { BirthLocationAdminController } from "./birth-location-admin.controller";

test("birth-place admin controller is mounted behind both admin authentication and permission guards", () => {
  assert.equal(Reflect.getMetadata(PATH_METADATA, BirthLocationAdminController), "admin/locations/birth");
  assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, BirthLocationAdminController), [
    AdminAuthGuard,
    AdminPermissionGuard,
  ]);
});

test("catalogue stats is GET-only and requires the locations:verify permission", () => {
  const descriptor = Object.getOwnPropertyDescriptor(BirthLocationAdminController.prototype, "getCatalogueStats");
  assert.ok(descriptor);
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor.value), "stats");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor.value), 0);
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, descriptor.value), "locations:verify");
});

test("pending queue is GET-only and requires the locations:verify permission", () => {
  const descriptor = Object.getOwnPropertyDescriptor(BirthLocationAdminController.prototype, "listPending");
  assert.ok(descriptor);
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor.value), "pending");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor.value), 0);
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, descriptor.value), "locations:verify");
});

test("candidate submission is POST-only and requires the locations:submit permission", () => {
  const descriptor = Object.getOwnPropertyDescriptor(BirthLocationAdminController.prototype, "submit");
  assert.ok(descriptor);
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor.value), "references");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor.value), 1);
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, descriptor.value), "locations:submit");
});

test("batch candidate submission is POST-only and requires the locations:submit permission", () => {
  const descriptor = Object.getOwnPropertyDescriptor(BirthLocationAdminController.prototype, "submitBatch");
  assert.ok(descriptor);
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor.value), "references/batch");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor.value), 1);
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, descriptor.value), "locations:submit");
});

test("verification is a POST endpoint and requires the locations:verify permission", () => {
  const descriptor = Object.getOwnPropertyDescriptor(BirthLocationAdminController.prototype, "verify");
  assert.ok(descriptor);
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor.value), "references/:id/verify");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor.value), 1);
  assert.equal(Reflect.getMetadata(ADMIN_PERMISSION_KEY, descriptor.value), "locations:verify");
});

test("controller forwards the authenticated actor and exact review payloads to the service", async () => {
  const calls: unknown[][] = [];
  const service = {
    getCatalogueStats: async () => ({ total: 0, verified: 0, pending: 0 }),
    listPending: async () => [{ id: "pending-id" }],
    submit: async (...args: unknown[]) => { calls.push(["submit", ...args]); return { verificationStatus: "pending" }; },
    submitBatch: async (...args: unknown[]) => { calls.push(["submitBatch", ...args]); return { total: 1, submitted: 1, failed: 0 }; },
    verify: async (...args: unknown[]) => { calls.push(["verify", ...args]); return { verificationStatus: "verified" }; },
  };
  const controller = new BirthLocationAdminController(service as never);
  const request = { adminUser: { id: "authenticated-admin-id" } };
  const candidate = { localityName: "Jaipur", sourceProvider: "geonames" };
  const verification = {
    verificationNotes: "Independently checked source, hierarchy, coordinates and timezone.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, timeZone: true },
  };

  assert.deepEqual(await controller.getCatalogueStats(), { total: 0, verified: 0, pending: 0 });
  assert.deepEqual(await controller.listPending(), [{ id: "pending-id" }]);
  assert.deepEqual(await controller.submit(request, candidate as never), { verificationStatus: "pending" });
  const batch = { candidates: [candidate] };
  assert.deepEqual(await controller.submitBatch(request, batch), { total: 1, submitted: 1, failed: 0 });
  assert.deepEqual(await controller.verify(request, "00000000-0000-4000-8000-000000000001", verification), {
    verificationStatus: "verified",
  });
  assert.deepEqual(calls, [
    ["submit", "authenticated-admin-id", candidate],
    ["submitBatch", "authenticated-admin-id", batch.candidates],
    ["verify", "authenticated-admin-id", "00000000-0000-4000-8000-000000000001", verification],
  ]);
});
