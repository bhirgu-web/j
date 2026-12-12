import { strict as assert } from "node:assert";
import { test } from "node:test";
import { classifyVaraAtSunrise } from "./panchang-vara";

test("classifies Vara from local sunrise weekday", () => {
  // 2024-04-07 23:59 UTC is still Monday in Kiritimati (UTC+14).
  assert.equal(classifyVaraAtSunrise("2024-04-07T23:59:00.000Z", "Pacific/Kiritimati").name, "Monday");
  // The same instant is Sunday in UTC.
  assert.equal(classifyVaraAtSunrise("2024-04-07T23:59:00.000Z", "UTC").name, "Sunday");
  assert.equal(classifyVaraAtSunrise("2024-04-08T00:30:00.000Z", "Asia/Kolkata").name, "Monday");
});

test("returns Hindi Vara and ruling graha", () => {
  const result = classifyVaraAtSunrise("2024-04-08T00:30:00.000Z", "Asia/Kolkata");
  assert.equal(result.nameHi, "सोमवार");
  assert.equal(result.ruler, "Moon");
  assert.equal(result.rulerHi, "चन्द्र");
});

test("rejects invalid sunrise instants and timezones", () => {
  assert.throws(() => classifyVaraAtSunrise("2024-04-08", "Asia/Kolkata"), /canonical UTC sunrise/);
  assert.throws(() => classifyVaraAtSunrise("2024-04-08T00:30:00.000Z", "Not/AZone"), /IANA timezone/);
});
