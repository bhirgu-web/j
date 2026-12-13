import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateHoraPeriods } from "./hora-periods.research";

test("calculates twelve variable daytime and twelve night-time planetary horas", () => {
  const result = calculateHoraPeriods(
    "2024-04-07T00:30:00.000Z",
    "2024-04-07T12:30:00.000Z",
    "2024-04-08T00:30:00.000Z",
    "Asia/Kolkata",
  );
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.vara, "Sunday");
  assert.equal(result.periods.length, 24);
  assert.equal(result.periods[0].planet, "Sun");
  assert.equal(result.periods[1].planet, "Venus");
  assert.equal(result.periods[2].planet, "Mercury");
  assert.equal(result.periods[11].period, "day");
  assert.equal(result.periods[12].period, "night");
  assert.equal(result.periods[12].planet, "Jupiter");
  assert.equal(result.periods[23].planet, "Mercury");
  assert.equal(result.periods[0].startUtc, "2024-04-07T00:30:00.000Z");
  assert.equal(result.periods[11].endUtc, "2024-04-07T12:30:00.000Z");
  assert.equal(result.periods[23].endUtc, "2024-04-08T00:30:00.000Z");
});

test("weekday lord is determined at sunrise in the supplied timezone", () => {
  const result = calculateHoraPeriods(
    "2024-04-07T18:30:00.000Z",
    "2024-04-08T00:30:00.000Z",
    "2024-04-08T12:30:00.000Z",
    "Asia/Kolkata",
  );
  assert.equal(result.vara, "Monday");
  assert.equal(result.periods[0].planet, "Moon");
});

test("rejects invalid instants, timezone and event ordering", () => {
  assert.throws(() => calculateHoraPeriods("bad", "2024-04-07T12:30:00.000Z", "2024-04-08T00:30:00.000Z", "Asia/Kolkata"), /canonical UTC/);
  assert.throws(() => calculateHoraPeriods("2024-04-07T12:30:00.000Z", "2024-04-07T00:30:00.000Z", "2024-04-08T00:30:00.000Z", "Asia/Kolkata"), /sunrise < sunset/);
  assert.throws(() => calculateHoraPeriods("2024-04-07T00:30:00.000Z", "2024-04-07T12:30:00.000Z", "2024-04-08T00:30:00.000Z", "Not/AZone"), /IANA timezone/);
});


test("rejects impossible calendar dates in UTC sunrise boundaries", () => {
  assert.throws(() => calculateHoraPeriods(
    "2026-02-30T06:00:00Z",
    "2026-02-30T18:00:00Z",
    "2026-03-01T06:00:00Z",
    "Asia/Kolkata",
  ), /real calendar date/);
});
