import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { canSignInAsCustomer, CustomerOtpService, isOtpVerificationRateLimited } from "./customer-otp.service";

test("normalizes Indian mobile numbers to +91 E.164", () => {
  const service = new CustomerOtpService({} as never, {} as never);
  const normalize = (service as unknown as { normalizePhone(value: unknown): string }).normalizePhone.bind(service);
  assert.equal(normalize("9876543210"), "+919876543210");
  assert.equal(normalize("+91 98765-43210"), "+919876543210");
  assert.equal(normalize("919876543210"), "+919876543210");
});

test("rejects invalid or non-Indian mobile numbers", () => {
  const service = new CustomerOtpService({} as never, {} as never);
  const normalize = (service as unknown as { normalizePhone(value: unknown): string }).normalizePhone.bind(service);
  for (const value of ["1234567890", "5876543210", "+1 2025550100", "", null, 9876543210]) {
    assert.throws(() => normalize(value));
  }
});

test("OTP HMAC is deterministic and requires a strong secret", () => {
  const service = new CustomerOtpService({} as never, {} as never);
  process.env.OTP_HASH_SECRET = "test-only-secret-with-at-least-32-characters";
  const hash = (service as unknown as { keyedHash(value: string): string }).keyedHash.bind(service);
  const first = hash("+919876543210:123456");
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(hash("+919876543210:123456"), first);
  assert.notEqual(hash("+919876543210:123457"), first);
  delete process.env.OTP_HASH_SECRET;
  delete process.env.AUTH_TOKEN_SECRET;
  assert.throws(() => hash("anything"), ServiceUnavailableException);
});

test("customer OTP cannot enroll unassigned, suspended, or mixed-role accounts", () => {
  assert.equal(canSignInAsCustomer("active", ["customer"]), true);
  assert.equal(canSignInAsCustomer("active", []), false);
  assert.equal(canSignInAsCustomer("active", ["admin"]), false);
  assert.equal(canSignInAsCustomer("active", ["customer", "admin"]), false);
  assert.equal(canSignInAsCustomer("suspended", ["customer"]), false);
});

test("MSG91 OTP delivery uses the configured six-digit custom OTP request", async () => {
  const service = new CustomerOtpService({} as never, {} as never);
  const send = (service as unknown as { sendWithMsg91(phone: string, otp: string): Promise<void> }).sendWithMsg91.bind(service);
  const oldAuth = process.env.MSG91_AUTH_KEY;
  const oldTemplate = process.env.MSG91_OTP_TEMPLATE_ID;
  const oldFetch = globalThis.fetch;
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  process.env.MSG91_AUTH_KEY = "test-auth-key";
  process.env.MSG91_OTP_TEMPLATE_ID = "test-template-id";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(JSON.stringify({ type: "success", request_id: "test-request" }), { status: 200 });
  }) as typeof fetch;
  try {
    await send("+919876543210", "123456");
    const url = new URL(requestUrl);
    assert.equal(url.origin, "https://control.msg91.com");
    assert.equal(url.pathname, "/api/v5/otp");
    assert.equal(url.searchParams.get("template_id"), "test-template-id");
    assert.equal(url.searchParams.get("mobile"), "919876543210");
    assert.equal(url.searchParams.get("otp"), "123456");
    assert.equal(url.searchParams.get("otp_length"), "6");
    assert.equal(url.searchParams.get("otp_expiry"), "5");
    assert.equal(requestInit?.method, "POST");
    assert.equal(new Headers(requestInit?.headers).get("authkey"), "test-auth-key");
  } finally {
    globalThis.fetch = oldFetch;
    if (oldAuth === undefined) delete process.env.MSG91_AUTH_KEY; else process.env.MSG91_AUTH_KEY = oldAuth;
    if (oldTemplate === undefined) delete process.env.MSG91_OTP_TEMPLATE_ID; else process.env.MSG91_OTP_TEMPLATE_ID = oldTemplate;
  }
});

test("MSG91 delivery fails closed when credentials are missing or provider rejects the request", async () => {
  const service = new CustomerOtpService({} as never, {} as never);
  const send = (service as unknown as { sendWithMsg91(phone: string, otp: string): Promise<void> }).sendWithMsg91.bind(service);
  const oldAuth = process.env.MSG91_AUTH_KEY;
  const oldTemplate = process.env.MSG91_OTP_TEMPLATE_ID;
  const oldFetch = globalThis.fetch;
  try {
    delete process.env.MSG91_AUTH_KEY;
    delete process.env.MSG91_OTP_TEMPLATE_ID;
    await assert.rejects(send("+919876543210", "123456"), ServiceUnavailableException);
    process.env.MSG91_AUTH_KEY = "test-auth-key";
    process.env.MSG91_OTP_TEMPLATE_ID = "test-template-id";
    globalThis.fetch = (async () => new Response(JSON.stringify({ type: "error", message: "provider rejection" }), { status: 200 })) as typeof fetch;
    await assert.rejects(send("+919876543210", "123456"), ServiceUnavailableException);
    globalThis.fetch = (async () => { throw new Error("network failure"); }) as typeof fetch;
    await assert.rejects(send("+919876543210", "123456"), ServiceUnavailableException);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldAuth === undefined) delete process.env.MSG91_AUTH_KEY; else process.env.MSG91_AUTH_KEY = oldAuth;
    if (oldTemplate === undefined) delete process.env.MSG91_OTP_TEMPLATE_ID; else process.env.MSG91_OTP_TEMPLATE_ID = oldTemplate;
  }
});

test("customer OTP verification is capped at five failed attempts per phone in a rolling hour", () => {
  const now = Date.now();
  assert.equal(isOtpVerificationRateLimited(new Date(now - 30 * 60 * 1000), 5, now), true);
  assert.equal(isOtpVerificationRateLimited(new Date(now - 30 * 60 * 1000), 4, now), false);
  assert.equal(isOtpVerificationRateLimited(new Date(now - 61 * 60 * 1000), 5, now), false);
});

test("customer development OTP is enabled only for the exact staging API environment", () => {
  const service = new CustomerOtpService({} as never, {} as never);
  const enabled = (service as unknown as { devOtpEnabled(): boolean }).devOtpEnabled.bind(service);
  const keys = ["APP_ENV", "OTP_DEV_MODE", "RENDER_SERVICE_NAME"] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.APP_ENV = "staging";
    process.env.OTP_DEV_MODE = "true";
    process.env.RENDER_SERVICE_NAME = "kpfj-staging-api-qxli";
    assert.equal(enabled(), true);
    for (const [key, value] of [["APP_ENV", "production"], ["APP_ENV", "development"], ["OTP_DEV_MODE", "false"], ["RENDER_SERVICE_NAME", "another-service"]] as const) {
      process.env.APP_ENV = "staging";
      process.env.OTP_DEV_MODE = "true";
      process.env.RENDER_SERVICE_NAME = "kpfj-staging-api-qxli";
      process.env[key] = value;
      assert.equal(enabled(), false, `must reject ${key}=${value}`);
    }
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key]!;
    }
  }
});
