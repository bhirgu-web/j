import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { EphemerisResearchService } from "./ephemeris-research.service";

function mockDatabase() {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const database = { query: async (sql: string, values: unknown[] = []) => {
    calls.push({ sql, values });
    return { rows: [{ id: "00000000-0000-4000-8000-000000000001", created_at: "2026-12-07T00:00:00.000Z" }] };
  } } as never;
  return { database, calls };
}
const valid = {
  epochUtc: "2026-01-01T00:00:00Z", timeScale: "UTC", coordinateOrigin: "geocentric",
  frame: "tropical", jplVersion: "DE440", indianVersion: "IAE-2026",
  observations: [
    { source: "NASA_JPL", version: "DE440", planets: { sun: 280.1, moon: 10.2, mars: 120.5 } },
    { source: "IMD_IAE", version: "IAE-2026", planets: { sun: 280.0, moon: 10.4, mars: 120.0 } },
  ],
};

test("registers JPL and Indian Astronomical Ephemeris as research-only sources", () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  const result = service.getSources();
  assert.equal(result.researchOnly, true);
  assert.equal(result.sources.length, 2);
  assert.equal(result.sources[0].liveCalculation, false);
});

test("compares matching source observations and persists reproducible provenance", async () => {
  const mock = mockDatabase();
  const service = new EphemerisResearchService(mock.database);
  const result = await service.compare("researcher-id", valid);
  assert.equal(result.calculationPerformed, false);
  assert.equal(result.differences.sun.absoluteDifferenceDegrees, 0.1);
  assert.equal(result.differences.moon.signedDifferenceDegrees, -0.2);
  assert.ok(mock.calls[0].sql.includes("ephemeris_research_comparisons"));
  assert.equal(mock.calls[0].values[14], "researcher-id");
});

test("rejects a missing timezone offset, mismatched planets and invalid longitude", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(() => service.compare("user", { ...valid, epochUtc: "2026-01-01T00:00:00" }), BadRequestException);
  await assert.rejects(() => service.compare("user", { ...valid, observations: [
    valid.observations[0], { source: "IMD_IAE", version: "IAE-2026", planets: { moon: 10.4 } },
  ] }), BadRequestException);
  await assert.rejects(() => service.compare("user", { ...valid, observations: [
    { source: "NASA_JPL", version: "DE440", planets: { sun: 360 } }, valid.observations[1],
  ] }), BadRequestException);
});

test("sidereal observations require explicit ayanamsha", async () => {
  const service = new EphemerisResearchService(mockDatabase().database);
  await assert.rejects(() => service.compare("user", { ...valid, frame: "sidereal" }), BadRequestException);
});
