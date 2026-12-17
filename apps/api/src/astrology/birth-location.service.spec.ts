import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { BirthLocationService } from "./birth-location.service";

function mockDatabase(rows: unknown[] = []) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  return {
    calls,
    database: {
      query: async (sql: string, values: unknown[] = []) => {
        calls.push({ sql, values });
        return { rows };
      },
    } as never,
  };
}

test("search returns only verified locations with full hierarchy labels", async () => {
  const row = {
    id: "00000000-0000-4000-8000-000000000001",
    localityName: "Jaipur", subdistrictName: "Sanganer", districtName: "Jaipur",
    stateProvinceName: "Rajasthan", countryName: "India",
  };
  const mock = mockDatabase([row]);
  const service = new BirthLocationService(mock.database);
  const result = await service.search({ q: "  Jai   pur ", countryCode: "in" });
  assert.equal(result.requiresExplicitSelection, true);
  assert.equal(result.catalogueReady, true);
  assert.equal(result.results[0].displayLabel, "Jaipur, Sanganer, Jaipur, Rajasthan, India");
  assert.match(mock.calls[0].sql, /verification_status = 'verified'/);
  assert.match(mock.calls[0].sql, /starts_with\\(lower\\(locality_name\\), lower\\(\\$4\\)\\)/);
  assert.equal(mock.calls[0].values[0], "%Jai pur%");
  assert.equal(mock.calls[0].values[1], "IN");
});

test("rejects short search text and invalid filters", async () => {
  const service = new BirthLocationService(mockDatabase().database);
  await assert.rejects(() => service.search({ q: "J" }), BadRequestException);
  await assert.rejects(() => service.search({ q: "Jaipur", countryCode: "IND" }), BadRequestException);
  await assert.rejects(() => service.search({ q: "Jaipur", limit: 100 }), BadRequestException);
});

test("search escapes SQL wildcard characters", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationService(mock.database);
  await service.search({ q: "A%_" });
  assert.equal(mock.calls[0].values[0], "%A\\%\\_%");
});

test("selected place lookup rejects malformed and unverified IDs", async () => {
  const service = new BirthLocationService(mockDatabase().database);
  await assert.rejects(() => service.getVerifiedById("not-a-uuid"), BadRequestException);
  await assert.rejects(() => service.getVerifiedById("00000000-0000-4000-8000-000000000001"), NotFoundException);
});

test("reports when the verified customer catalogue is empty", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationService(mock.database);
  const result = await service.search({ q: "Jaipur", countryCode: "IN" });
  assert.equal(result.catalogueReady, false);
  assert.equal(result.results.length, 0);
  assert.equal(mock.calls.length, 2);
  assert.match(mock.calls[1].sql, /verification_status = 'verified'/);
});


test("catalogue readiness is scoped to the requested country", async () => {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const database = {
    query: async (sql: string, values: unknown[] = []) => {
      calls.push({ sql, values });
      return { rows: [] };
    },
  } as never;
  const service = new BirthLocationService(database);
  const result = await service.search({ q: "Jaipur", countryCode: "IN" });
  assert.equal(result.catalogueReady, false);
  assert.equal(calls.length, 2);
  assert.match(calls[1].sql, /country_code = \$1/);
  assert.deepEqual(calls[1].values, ["IN"]);
});
