import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { CustomerPanchangController } from "./customer-panchang.controller";

test("customer Panchang preview is a GET endpoint under /panchang", () => {
  assert.equal(Reflect.getMetadata(PATH_METADATA, CustomerPanchangController), "panchang");
  const descriptor = Object.getOwnPropertyDescriptor(CustomerPanchangController.prototype, "preview");
  assert.equal(Reflect.getMetadata(PATH_METADATA, descriptor!.value), "preview");
  assert.equal(Reflect.getMetadata(METHOD_METADATA, descriptor!.value), 0);
});

test("customer Panchang preview is disabled unless explicitly enabled", async () => {
  const previous = process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  const controller = new CustomerPanchangController({} as never);
  try {
    await assert.rejects(
      () => controller.preview("00000000-0000-4000-8000-000000000001", "2026-12-11"),
      (error: unknown) => error instanceof ForbiddenException,
    );
  } finally {
    if (previous === undefined) delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
    else process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = previous;
  }
});

test("customer Panchang preview validates required query values when enabled", async () => {
  const previous = process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = "true";
  const controller = new CustomerPanchangController({} as never);
  try {
    await assert.rejects(() => controller.preview(undefined, "2026-12-11"));
    await assert.rejects(() => controller.preview("00000000-0000-4000-8000-000000000001", "11-12-2026"));
  } finally {
    if (previous === undefined) delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
    else process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = previous;
  }
});

test("customer Panchang preview accepts ISO date syntax and rejects impossible calendar dates", async () => {
  const previous = process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
  process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = "true";
  const lookupReached = new Error("verified location lookup reached");
  const controller = new CustomerPanchangController({
    getVerifiedById: async () => { throw lookupReached; },
  } as never);
  try {
    await assert.rejects(
      () => controller.preview("00000000-0000-4000-8000-000000000001", "2026-12-11"),
      (error: unknown) => error === lookupReached,
    );
    await assert.rejects(
      () => controller.preview("00000000-0000-4000-8000-000000000001", "2026-02-30"),
      (error: unknown) => error instanceof BadRequestException,
    );
  } finally {
    if (previous === undefined) delete process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED;
    else process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED = previous;
  }
});
