import { strict as assert } from "node:assert";
import { test } from "node:test";
import { GUARDS_METADATA, PATH_METADATA, METHOD_METADATA, ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { CustomerKundliController } from "./customer-kundli.controller";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { CustomerKundliPreviewValidationPipe } from "./customer-kundli-preview.dto";

test("customer Kundli preview is a POST endpoint protected by customer authentication", () => {
  assert.equal(Reflect.getMetadata(PATH_METADATA, CustomerKundliController), "kundli");
  assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, CustomerKundliController), [CustomerAuthGuard]);
  const descriptor = Object.getOwnPropertyDescriptor(CustomerKundliController.prototype, "preview");
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor!.value), "preview");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor!.value), 1);
});

test("preview route installs the strict runtime body validation pipe", () => {
  const metadata = Reflect.getMetadata(ROUTE_ARGS_METADATA, CustomerKundliController, "preview") ??
    Reflect.getMetadata(ROUTE_ARGS_METADATA, CustomerKundliController.prototype, "preview");
  assert.ok(metadata, "Nest route argument metadata should be present");
  const parameterPipes = Object.values(metadata as Record<string, { pipes?: unknown[] }>)
    .flatMap((entry) => entry.pipes ?? []);
  assert.ok(
    parameterPipes.includes(CustomerKundliPreviewValidationPipe),
    "customer preview body must use the strict runtime validation pipe",
  );
});

test("preview forwards only place reference and local birth date/time, not client identity or trust fields", async () => {
  let received: unknown;
  const controller = new CustomerKundliController({
    calculate: async (userId: string, input: unknown) => { received = { userId, input }; return { kundli: { releaseStatus: "research_only" } }; },
  } as never);
  const result = await controller.preview(
    { customerUser: { id: "authenticated-user-id" } },
    {
      birthPlaceId: "verified-place-id",
      localDate: "1990-05-20",
      localTime: "14:35",
      userId: "attacker-user-id",
      latitude: 0,
      longitude: 0,
      timeZone: "Etc/UTC",
      verificationStatus: "verified",
    } as never,
  );
  assert.deepEqual(received, {
    userId: "authenticated-user-id",
    input: { birthPlaceId: "verified-place-id", localDate: "1990-05-20", localTime: "14:35" },
  });
  assert.equal((result as { kundli: { releaseStatus: string } }).kundli.releaseStatus, "research_only");
});
