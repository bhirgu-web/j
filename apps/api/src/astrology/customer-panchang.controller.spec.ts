import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException, ForbiddenException, HttpException } from "@nestjs/common";
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { CustomerPanchangController } from "./customer-panchang.controller";

test("customer Panchang preview is a GET endpoint protected by customer authentication", () => {
  assert.equal(Reflect.getMetadata(PATH_METADATA, CustomerPanchangController), "panchang");
  assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, CustomerPanchangController), [CustomerAuthGuard]);
  const descriptor = Object.getOwnPropertyDescriptor(CustomerPanchangController.prototype, "preview");
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor!.value), "preview");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor!.value), 0);
});

test("customer Panchang preview is disabled unless explicitly enabled", async () => {
  const previous = process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  const controller = new CustomerPanchangController({} as never, {} as never);
  try {
    await assert.rejects(
      () => controller.preview({ customerUser: { id: "customer-1" } }, "00000000-0000-4000-8000-000000000001", "2026-12-11"),
      (error: unknown) => error instanceof ForbiddenException,
    );
  } finally {
    if (previous === undefined) delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
    else process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = previous;
  }
});

test("customer Panchang preview validates required query values and calendar dates", async () => {
  const previous = process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = "true";
  const controller = new CustomerPanchangController({} as never, {} as never);
  try {
    await assert.rejects(() => controller.preview({ customerUser: { id: "customer-1" } }, undefined, "2026-12-11"));
    await assert.rejects(() => controller.preview({ customerUser: { id: "customer-1" } }, "00000000-0000-4000-8000-000000000001", "11-12-2026"));
    await assert.rejects(
      () => controller.preview({ customerUser: { id: "customer-1" } }, "00000000-0000-4000-8000-000000000001", "2026-02-30"),
      (error: unknown) => error instanceof BadRequestException,
    );
  } finally {
    if (previous === undefined) delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
    else process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = previous;
  }
});

test("customer Panchang preview rejects missing or invalid source-backed elevation before consuming quota", async () => {
  const previous = process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = "true";
  let quotaCalls = 0;
  const controller = new CustomerPanchangController(
    { getVerifiedById: async () => ({ timeZone: "Asia/Kolkata", latitude: 26.9124, longitude: 75.7873, elevationMeters: null }) } as never,
    { query: async () => { quotaCalls++; return { rows: [{ request_count: 1 }] }; } } as never,
  );
  try {
    await assert.rejects(
      () => controller.preview(
        { customerUser: { id: "authenticated-customer" } },
        "00000000-0000-4000-8000-000000000001",
        "2026-12-11",
      ),
      (error: unknown) => error instanceof BadRequestException && /elevation/i.test(error.message),
    );
    assert.equal(quotaCalls, 0);
  } finally {
    if (previous === undefined) delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
    else process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = previous;
  }
});

test("customer Panchang preview accepts a valid request, uses authenticated customer ID, and enforces shared quota", async () => {
  const previous = process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = "true";
  let quotaUser: string | undefined;
  let queryCount = 0;
  const controller = new CustomerPanchangController(
    { getVerifiedById: async () => ({ timeZone: "Asia/Kolkata", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430 }) } as never,
    { query: async (_sql: string, values: unknown[]) => { queryCount++; quotaUser = String(values[0]); return { rows: queryCount === 1 ? [{ request_count: 1 }] : [] }; } } as never,
  );
  try {
    const result = await controller.preview(
      { customerUser: { id: "authenticated-customer" } },
      "00000000-0000-4000-8000-000000000001",
      "2026-12-11",
    ) as {
      releaseStatus: string;
      nextSunrise?: { utcInstant: string };
      tithiTransitions?: { initial: { name: string }; transitions: Array<{ utcInstant: string; fromName: string; toName: string }> };
      limbTransitions?: {
        karana?: { initialName: string; transitions: Array<{ utcInstant: string }> };
        yoga?: { initialName: string; transitions: Array<{ utcInstant: string }> };
        nakshatra?: { initialName: string; transitions: Array<{ utcInstant: string }> };
      } | null;
    };
    assert.equal(result.releaseStatus, "research_only");
    assert.ok(result.nextSunrise?.utcInstant);
    assert.ok(result.limbTransitions);
    assert.ok(result.tithiTransitions?.initial.name);
    assert.ok(Array.isArray(result.tithiTransitions?.transitions));
    for (const limb of ["karana", "yoga", "nakshatra"] as const) {
      assert.ok(result.limbTransitions?.[limb]?.initialName);
      assert.ok(Array.isArray(result.limbTransitions?.[limb]?.transitions));
    }
    assert.equal(quotaUser, "authenticated-customer");
    await assert.rejects(
      () => controller.preview({ customerUser: { id: "authenticated-customer" } }, "00000000-0000-4000-8000-000000000001", "2026-12-11"),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 429,
    );
  } finally {
    if (previous === undefined) delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
    else process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = previous;
  }
});
