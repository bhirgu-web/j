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
    parameterPipes.some((pipe) => pipe instanceof CustomerKundliPreviewValidationPipe),
    "customer preview body must use a directly-bound strict runtime validation pipe instance",
  );
});

test("preview forwards only place reference and local birth date/time, not client identity or trust fields", async () => {
  let received: unknown;
  const controller = new CustomerKundliController({
    calculate: async (userId: string, input: unknown) => { received = { userId, input }; return { kundli: { releaseStatus: "research_only" } }; },
  } as never);
  const previousGate = process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED;
  process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED = "true";
  const result = await controller.preview(
    { customerUser: { id: "authenticated-user-id" } },
    {
      birthPlaceId: "verified-place-id",
      jatakName: "Test Jatak",
      localDate: "1990-05-20",
      localTime: "14:35",
      userId: "attacker-user-id",
      latitude: 0,
      longitude: 0,
      timeZone: "Etc/UTC",
      verificationStatus: "verified",
    } as never,
  );
  if (previousGate === undefined) delete process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED;
  else process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED = previousGate;
  assert.deepEqual(received, {
    userId: "authenticated-user-id",
    input: { birthPlaceId: "verified-place-id", jatakName: "Test Jatak", localDate: "1990-05-20", localTime: "14:35" },
  });
  assert.equal((result as { kundli: { releaseStatus: string } }).kundli.releaseStatus, "research_only");
});

test("real HTTP preview route enforces customer auth and strict body validation", async () => {
  const { Module, UnauthorizedException } = await import("@nestjs/common");
  const { NestFactory } = await import("@nestjs/core");
  const { BirthKundliService } = await import("./birth-kundli.service");

  const calls: Array<{ userId: string; input: unknown }> = [];
  class HttpTestModule {}
  const authServiceMock = {
    async authenticate(token: string) {
      if (token !== "test-customer-token") {
        throw new UnauthorizedException("Invalid session.");
      }
      return {
        id: "authenticated-http-user",
        session_audience: "customer",
        roles: ["customer"],
      };
    },
  };

  Module({
    controllers: [CustomerKundliController],
    providers: [
      {
        provide: BirthKundliService,
        useValue: {
          async calculate(userId: string, input: unknown) {
            calls.push({ userId, input });
            return { releaseStatus: "research_only" };
          },
        },
      },
    ],
  })(HttpTestModule);

  // Nest's test-module guard discovery instantiates class guards from reflected
  // metadata without reliably honoring this fixture's provider override. Keep
  // the production controller's guard declaration covered by the metadata test
  // above, and exercise the same real guard as an explicitly constructed global
  // guard for the HTTP integration test.
  const originalGuards = Reflect.getMetadata(GUARDS_METADATA, CustomerKundliController);
  Reflect.defineMetadata(GUARDS_METADATA, [], CustomerKundliController);
  const app = await NestFactory.create(HttpTestModule, { logger: ["error", "warn"] });
  app.useGlobalGuards(new CustomerAuthGuard(authServiceMock as never));
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
  const previousGate = process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED;
  try {
    const address = app.getHttpServer().address();
    assert.ok(address && typeof address === "object");
    const endpoint = `http://127.0.0.1:${address.port}/api/v1/kundli/preview`;
    const validBody = {
      birthPlaceId: "00000000-0000-4000-8000-000000000001",
      jatakName: "Test Jatak",
      localDate: "1990-05-20",
      localTime: "14:35",
    };

    const unauthenticated = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validBody),
    });
    assert.equal(unauthenticated.status, 401);

    const invalidBody = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer test-customer-token" },
      body: JSON.stringify({ ...validBody, userId: "attacker-user", latitude: 0, timeZone: "Etc/UTC" }),
    });
    assert.equal(invalidBody.status, 400, await invalidBody.text());
    assert.equal(calls.length, 0);

    delete process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED;
    const disabledByDefault = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer test-customer-token" },
      body: JSON.stringify(validBody),
    });
    assert.equal(disabledByDefault.status, 403);
    assert.equal(calls.length, 0);

    process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED = "true";
    const accepted = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer test-customer-token" },
      body: JSON.stringify(validBody),
    });
    assert.equal(accepted.status, 201);
    assert.deepEqual(calls, [{
      userId: "authenticated-http-user",
      input: validBody,
    }]);

    process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED = "false";
    const disabledAfterOptOut = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer test-customer-token" },
      body: JSON.stringify(validBody),
    });
    assert.equal(disabledAfterOptOut.status, 403);
    assert.equal(calls.length, 1);
  } finally {
    if (previousGate === undefined) delete process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED;
    else process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED = previousGate;
    await app.close();
    Reflect.defineMetadata(GUARDS_METADATA, originalGuards, CustomerKundliController);
  }
});
