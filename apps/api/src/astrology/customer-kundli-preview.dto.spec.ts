import { strict as assert } from "node:assert";
import { test } from "node:test";
import { CustomerKundliPreviewValidationPipe } from "./customer-kundli-preview.dto";

const pipe = new CustomerKundliPreviewValidationPipe();
const valid = {
  birthPlaceId: "00000000-0000-4000-8000-000000000001",
  localDate: "1990-05-20",
  localTime: "14:35",
};

test("accepts only the three supported customer preview fields", () => {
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

test("rejects invalid local times and accepts seconds precision", () => {
  assert.throws(() => pipe.transform({ ...valid, localTime: "25:61" }), /HH:mm/);
  assert.deepEqual(pipe.transform({ ...valid, localTime: "14:35:09" }).localTime, "14:35:09");
});

test("rejects non-object bodies and arrays", () => {
  assert.throws(() => pipe.transform(null), /JSON object/);
  assert.throws(() => pipe.transform([]), /JSON object/);
});

test("accepts and normalizes an optional Jatak display name", () => {
  assert.equal(pipe.transform({ ...valid, jatakName: "  Sandeep   Kumar  " }).jatakName, "Sandeep Kumar");
});

test("rejects blank or oversized Jatak display names", () => {
  assert.throws(() => pipe.transform({ ...valid, jatakName: "   " }), /jatakName/);
  assert.throws(() => pipe.transform({ ...valid, jatakName: "x".repeat(101) }), /jatakName/);
});
