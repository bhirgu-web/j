import { strict as assert } from "node:assert";
import { test } from "node:test";
import { CustomerKundliPreviewValidationPipe } from "./customer-kundli-preview.dto";

const pipe = new CustomerKundliPreviewValidationPipe();
const valid = {
  birthPlaceId: "00000000-0000-4000-8000-000000000001",
  jatakName: "Test Jatak",
  localDate: "1990-05-20",
  localTime: "14:35",
};

test("accepts only the four supported customer preview fields", () => {
  assert.deepEqual(pipe.transform(valid), valid);
});

test("rejects client-supplied identity, coordinates, timezone and verification claims", () => {
  for (const field of ["userId", "latitude", "longitude", "timeZone", "verificationStatus"]) {
    assert.throws(() => pipe.transform({ ...valid, [field]: "attacker-value" }), /Unexpected Kundli preview field/);
  }
});

test("rejects malformed place IDs and invalid calendar dates", () => {
  assert.throws(() => pipe.transform({ ...valid, birthPlaceId: "jaipur" }), /UUID/);
  assert.throws(() => pipe.transform({ ...valid, localDate: "2025-02-29" }), /valid calendar date/);
  assert.throws(() => pipe.transform({ ...valid, localDate: "2024-02-30" }), /valid calendar date/);
});

test("rejects empty and overlong jatak names", () => {\n  assert.throws(() => pipe.transform({ ...valid, jatakName: "  " }), /jatakName/);\n  assert.throws(() => pipe.transform({ ...valid, jatakName: "x".repeat(101) }), /jatakName/);\n});\n\ntest("rejects invalid local times and accepts seconds precision", () => {
  assert.throws(() => pipe.transform({ ...valid, localTime: "25:61" }), /HH:mm/);
  assert.deepEqual(pipe.transform({ ...valid, localTime: "14:35:09" }).localTime, "14:35:09");
});

test("rejects non-object bodies and arrays", () => {
  assert.throws(() => pipe.transform(null), /JSON object/);
  assert.throws(() => pipe.transform([]), /JSON object/);
});
