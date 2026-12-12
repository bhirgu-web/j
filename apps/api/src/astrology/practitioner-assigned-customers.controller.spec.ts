import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { PractitionerAssignedCustomersController } from "./practitioner-assigned-customers.controller";

function makeController() {
  const calls: unknown[] = [];
  const service = {
    listAssignedCustomersForPractitioner: async (input: unknown) => {
      calls.push(input);
      return [{ customer_id: "customer-1", resource_type: "kundli" }];
    },
  };
  return { controller: new PractitionerAssignedCustomersController(service as never), calls };
}

test("Pandit session lists only its own assigned customer scope", async () => {
  const { controller, calls } = makeController();
  const result = await controller.list({ panditUser: { id: "pandit-1" } });
  assert.equal(result[0].customer_id, "customer-1");
  assert.deepEqual(calls, [{
    actor: { id: "pandit-1", role: "pandit" }, practitionerRole: "pandit",
  }]);
});

test("Jyotishi session lists only its own assigned customer scope", async () => {
  const { controller, calls } = makeController();
  await controller.list({ jyotishiUser: { id: "jyotishi-1" } });
  assert.deepEqual(calls, [{
    actor: { id: "jyotishi-1", role: "jyotishi" }, practitionerRole: "jyotishi",
  }]);
});

test("admin session cannot use practitioner assigned-customer listing", async () => {
  const { controller, calls } = makeController();
  await assert.rejects(() => controller.list({}), ForbiddenException);
  assert.equal(calls.length, 0);
});
