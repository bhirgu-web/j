import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveBirthTimeToUtc } from "./birth-time";

test("resolves India local civil time to the correct UTC instant", () => {
  const result=resolveBirthTimeToUtc("2000-01-01","12:00","Asia/Kolkata");
  assert.equal(result.utcInstant,"2000-01-01T06:30:00.000Z");
  assert.equal(result.utcOffsetSeconds,19800);
  assert.equal(result.timeZone,"Asia/Kolkata");
});

test("rejects nonexistent daylight-saving wall-clock times", () => {
  assert.throws(
    () => resolveBirthTimeToUtc("2024-03-10","02:30","America/New_York"),
    /does not exist/
  );
});

test("rejects ambiguous daylight-saving wall-clock times", () => {
  assert.throws(
    () => resolveBirthTimeToUtc("2024-11-03","01:30","America/New_York"),
    /ambiguous/
  );
});

test("rejects invalid calendar values and invalid IANA zones", () => {
  assert.throws(() => resolveBirthTimeToUtc("2024-02-30","10:00","Asia/Kolkata"), TypeError);
  assert.throws(() => resolveBirthTimeToUtc("2024-01-01","25:00","Asia/Kolkata"), TypeError);
  assert.throws(() => resolveBirthTimeToUtc("2024-01-01","10:00","Mars/Olympus"), TypeError);
});

test("preserves seconds and supports valid historical calendar years", () => {
  const result=resolveBirthTimeToUtc("1890-01-01","10:15:30","Asia/Kolkata");
  assert.ok(Number.isFinite(Date.parse(result.utcInstant)));
  assert.equal(result.localTime,"10:15:30");
});
