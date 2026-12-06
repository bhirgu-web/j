import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { CustomerAuthController } from "./customer-auth.controller";

type AddressValidation = {
  normalizeAddressPhone(value: unknown): string;
  validateAddress(body: Record<string, unknown>): {
    label: string;
    recipientName: string;
    phone: string;
    addressLine1: string;
    addressLine2: string | null;
    landmark: string | null;
    state: string;
    district: string | null;
    city: string;
    pinCode: string;
    isDefault: boolean;
  };
};

const controller = new CustomerAuthController({} as never, {} as never, {} as never);
const validation = controller as unknown as AddressValidation;

test("customer address phone numbers normalize to Indian E.164", () => {
  assert.equal(validation.normalizeAddressPhone("9876543210"), "+919876543210");
  assert.equal(validation.normalizeAddressPhone("+91 98765-43210"), "+919876543210");
  assert.equal(validation.normalizeAddressPhone("919876543210"), "+919876543210");
});

test("customer address rejects invalid or non-Indian phone numbers", () => {
  for (const value of ["1234567890", "+1 2025550100", "987654321", "", null, 9876543210]) {
    assert.throws(() => validation.normalizeAddressPhone(value), BadRequestException);
  }
});

test("customer address validation trims fields and applies safe optional-field limits", () => {
  const address = validation.validateAddress({
    label: "  घर  ",
    recipientName: "  Customer Name  ",
    phoneNumber: "9876543210",
    addressLine1: "  12 Temple Road  ",
    addressLine2: "x".repeat(240),
    landmark: "y".repeat(140),
    state: "  Rajasthan  ",
    district: "z".repeat(100),
    city: "  Jaipur  ",
    pinCode: "302001",
    isDefault: true,
  });
  assert.equal(address.label, "घर");
  assert.equal(address.recipientName, "Customer Name");
  assert.equal(address.phone, "+919876543210");
  assert.equal(address.addressLine1, "12 Temple Road");
  assert.equal(address.addressLine2?.length, 200);
  assert.equal(address.landmark?.length, 120);
  assert.equal(address.state, "Rajasthan");
  assert.equal(address.district?.length, 80);
  assert.equal(address.city, "Jaipur");
  assert.equal(address.pinCode, "302001");
  assert.equal(address.isDefault, true);
});

test("customer address validation rejects missing required fields and malformed PIN codes", () => {
  const valid = {
    recipientName: "Customer Name",
    phoneNumber: "9876543210",
    addressLine1: "12 Temple Road",
    state: "Rajasthan",
    city: "Jaipur",
    pinCode: "302001",
  };
  for (const patch of [
    { recipientName: "" },
    { addressLine1: " " },
    { state: "" },
    { city: "" },
    { pinCode: "30201" },
    { pinCode: "30A001" },
  ]) {
    assert.throws(
      () => validation.validateAddress({ ...valid, ...patch }),
      BadRequestException,
    );
  }
});

test("customer address default flag accepts only boolean true", () => {
  const base = {
    recipientName: "Customer Name",
    phoneNumber: "9876543210",
    addressLine1: "12 Temple Road",
    state: "Rajasthan",
    city: "Jaipur",
    pinCode: "302001",
  };
  assert.equal(validation.validateAddress({ ...base, isDefault: "true" }).isDefault, false);
  assert.equal(validation.validateAddress({ ...base, isDefault: 1 }).isDefault, false);
  assert.equal(validation.validateAddress({ ...base, isDefault: true }).isDefault, true);
});
