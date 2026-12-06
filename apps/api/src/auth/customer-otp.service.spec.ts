import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { canSignInAsCustomer, CustomerOtpService } from "./customer-otp.service";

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
