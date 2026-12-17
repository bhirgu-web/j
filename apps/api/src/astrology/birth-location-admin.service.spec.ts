import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException, ConflictException, InternalServerErrorException, NotFoundException } from "@nestjs/common";
import { BirthLocationAdminService } from "./birth-location-admin.service";

const place = {
  localityName: "Jaipur", localityType: "city", subdistrictName: "Sanganer",
  districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
  countryCode: "IN", latitude: 26.9124, longitude: 75.7873, elevationMeters: 430,
  timeZone: "Asia/Kolkata", sourceProvider: "government_registry", sourcePlaceId: "lgd:jaipur:123",
  administrativeHierarchy: [
    { level: "locality", name: "Jaipur" }, { level: "subdistrict", name: "Sanganer" },
    { level: "district", name: "Jaipur" }, { level: "state", name: "Rajasthan" },
    { level: "country", name: "India", code: "IN" }
  ],
};

function mockDatabase(submitterId: string | null = null) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const client = {
    query: async (sql: string, values: unknown[] = []) => {
      calls.push({ sql, values });
      if (sql.includes("INSERT INTO birth_place_references")) return { rows: [{ id: "00000000-0000-4000-8000-000000000001" }], rowCount: 1 };
      if (sql.includes("UPDATE birth_place_references")) {
        if (submitterId !== null && submitterId === values[1]) return { rows: [], rowCount: 0 };
        return { rows: [{ id: values[0], locality_name: "Jaipur", subdistrict_name: "Sanganer", district_name: "Jaipur", state_province_name: "Rajasthan", country_name: "India" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => undefined,
  };
  const database = {
    getPool: () => ({ connect: async () => client }),
    query: async (sql: string, values: unknown[] = []) => {
      calls.push({ sql, values });
      return { rows: [{
        id: "00000000-0000-4000-8000-000000000001",
        localityName: "Jaipur", localityType: "city", subdistrictName: "Sanganer",
        districtName: "Jaipur", stateProvinceName: "Rajasthan", countryName: "India",
        administrativeHierarchy: [{ level: "locality", name: "Jaipur" }],
        crosswalkReviewReference: "https://lgdirectory.gov.in/review/12345",
        crosswalkReviewerId: "reviewer-account-123",
        crosswalkReviewedAt: "2026-12-15T10:30:00.000Z",
      }], rowCount: 1 };
    },
  } as never;
  return { database, calls };
}

test("catalogue stats separates verified readiness from pending review records", async () => {
  const calls: string[] = [];
  const rows = [
    { verificationStatus: "verified", sourceProvider: "geonames", count: 12, latestCreatedAt: "2026-12-16T10:00:00.000Z" },
    { verificationStatus: "pending", sourceProvider: "geonames", count: 4, latestCreatedAt: "2026-12-17T09:00:00.000Z" },
    { verificationStatus: "needs_review", sourceProvider: "government_registry", count: 2, latestCreatedAt: "2026-12-15T09:00:00.000Z" },
  ];
  const database = {
    query: async (sql: string) => { calls.push(sql); return { rows }; },
  } as never;
  const service = new BirthLocationAdminService(database);
  const stats = await service.getCatalogueStats();
  assert.equal(stats.total, 18);
  assert.equal(stats.verified, 12);
  assert.equal(stats.pending, 6);
  assert.deepEqual(stats.statuses, { verified: 12, pending: 4, needs_review: 2 });
  assert.deepEqual(stats.sources, { geonames: 16, government_registry: 2 });
  assert.equal(stats.latestCreatedAt, "2026-12-17T09:00:00.000Z");
  assert.equal(stats.customerSearchReady, true);
  assert.match(calls[0], /GROUP BY verification_status, source_provider/);
});

test("empty catalogue stats explicitly report customer search as not ready", async () => {
  const database = { query: async () => ({ rows: [] }) } as never;
  const service = new BirthLocationAdminService(database);
  assert.deepEqual(await service.getCatalogueStats(), {
    total: 0, verified: 0, pending: 0, statuses: {}, sources: {},
    latestCreatedAt: null, customerSearchReady: false,
  });
});

test("submits complete sourced locations as pending, records submitter and writes audit log", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  const result = await service.submit("admin-user-id", { ...place, sourceEvidenceUrl: "https://lgdirectory.gov.in/example" });
  assert.equal(result.verificationStatus, "pending");
  assert.equal(result.displayLabel, "Jaipur, Sanganer, Jaipur, Rajasthan, India");
  const insert = mock.calls.find((call) => call.sql.includes("INSERT INTO birth_place_references"));
  assert.ok(insert?.sql.includes("submitted_by_user_id"));
  assert.equal(insert?.values[18], "admin-user-id");
  assert.ok(mock.calls.some((call) => call.sql.includes("location.birth_reference_submitted")));
});


test("pending queue exposes saved crosswalk provenance for Super Admin review", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  const rows = await service.listPending() as Array<Record<string, unknown>>;
  assert.equal(rows[0].crosswalkReviewReference, "https://lgdirectory.gov.in/review/12345");
  assert.equal(rows[0].crosswalkReviewerId, "reviewer-account-123");
  assert.equal(rows[0].crosswalkReviewedAt, "2026-12-15T10:30:00.000Z");
  const query = mock.calls.find((call) => call.sql.includes("FROM birth_place_references"));
  assert.ok(query?.sql.includes("crosswalk_review_reference"));
  assert.ok(query?.sql.includes("crosswalk_reviewer_id"));
  assert.ok(query?.sql.includes("crosswalk_reviewed_at"));
});

test("persists GeoNames crosswalk provenance while keeping the candidate pending", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  const result = await service.submit("admin-user-id", {
    ...place,
    sourceProvider: "geonames",
    sourcePlaceId: "geonames:12345",
    sourceEvidenceUrl: "https://www.geonames.org/12345/",
    importReviewReference: "https://lgdirectory.gov.in/review/12345",
    crosswalkReviewerId: "reviewer-account-123",
    crosswalkReviewedAt: "2026-12-15T10:30:00Z",
  });
  assert.equal(result.verificationStatus, "pending");
  const insert = mock.calls.find((call) => call.sql.includes("INSERT INTO birth_place_references"));
  assert.ok(insert?.sql.includes("crosswalk_review_reference"));
  assert.equal(insert?.values[15], "https://lgdirectory.gov.in/review/12345");
  assert.equal(insert?.values[16], "reviewer-account-123");
  assert.equal(insert?.values[17], "2026-12-15T10:30:00.000Z");
  assert.equal(insert?.values[18], "admin-user-id");
});

test("rejects an invalid crosswalk review calendar date before database access", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.submit("admin-user-id", {
    ...place,
    sourceProvider: "geonames",
    sourcePlaceId: "geonames:12345",
    sourceEvidenceUrl: "https://www.geonames.org/12345/",
    importReviewReference: "https://lgdirectory.gov.in/review/12345",
    crosswalkReviewerId: "reviewer-account-123",
    crosswalkReviewedAt: "2026-02-30T10:30:00Z",
  }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("rejects GeoNames candidate without complete crosswalk review provenance", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.submit("admin-user-id", {
    ...place,
    sourceProvider: "geonames",
    sourcePlaceId: "geonames:12345",
    sourceEvidenceUrl: "https://www.geonames.org/12345/",
  }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("maps invalid structured location input to HTTP bad request before database access", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(
    () => service.submit("admin-user-id", {
      ...place,
      administrativeHierarchy: place.administrativeHierarchy.map((item) =>
        item.level === "district" ? { ...item, name: "Ajmer" } : item),
      sourceEvidenceUrl: "https://lgdirectory.gov.in/example",
    }),
    BadRequestException,
  );
  assert.equal(mock.calls.length, 0);
});

test("rejects non-HTTPS evidence before writing", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.submit("admin-user-id", { ...place, sourceEvidenceUrl: "http://example.com" }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("verifies a pending record only when reviewer differs from submitter", async () => {
  const mock = mockDatabase("admin-user-id");
  const service = new BirthLocationAdminService(mock.database);
  const result = await service.verify("super-admin-id", "00000000-0000-4000-8000-000000000001", {
    verificationNotes: "Cross-checked official administrative source and hierarchy.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, timeZone: true },
  });
  assert.equal(result.verificationStatus, "verified");
  assert.equal(result.displayLabel, "Jaipur, Sanganer, Jaipur, Rajasthan, India");
  const update = mock.calls.find((call) => call.sql.includes("UPDATE birth_place_references"));
  assert.ok(update?.sql.includes("submitted_by_user_id IS DISTINCT FROM $2"));
  assert.deepEqual(JSON.parse(update?.values[3] as string), {
    sourceIdentity: true, administrativeHierarchy: true, coordinates: true, timeZone: true,
  });
  assert.ok(mock.calls.some((call) => call.sql.includes("location.birth_reference_verified")));
});

test("prevents a submitter from verifying their own candidate", async () => {
  const mock = mockDatabase("same-user");
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(
    () => service.verify("same-user", "00000000-0000-4000-8000-000000000001", {
      verificationNotes: "Cross-checked official administrative source and hierarchy.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, timeZone: true },
    }),
    NotFoundException,
  );
});

test("rejects verification when any geographic evidence check is missing", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.verify("super-admin-id", "00000000-0000-4000-8000-000000000001", {
    verificationNotes: "Cross-checked official administrative source and hierarchy.",
    verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, timeZone: false },
  }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});

test("rejects weak verification notes", async () => {
  const mock = mockDatabase();
  const service = new BirthLocationAdminService(mock.database);
  await assert.rejects(() => service.verify("super-admin-id", "00000000-0000-4000-8000-000000000001", { verificationNotes: "looks fine" }), BadRequestException);
  assert.equal(mock.calls.length, 0);
});


test("rolls back duplicate provider submissions and returns a conflict", async () => {
  const calls: string[] = [];
  let released = false;
  const duplicate = Object.assign(new Error("duplicate provider place"), { code: "23505" });
  const client = {
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes("INSERT INTO birth_place_references")) throw duplicate;
      return { rows: [], rowCount: 1 };
    },
    release: () => { released = true; },
  };
  const database = { getPool: () => ({ connect: async () => client }) } as never;
  const service = new BirthLocationAdminService(database);

  await assert.rejects(
    () => service.submit("admin-user-id", { ...place, sourceEvidenceUrl: "https://lgdirectory.gov.in/example" }),
    ConflictException,
  );
  assert.ok(calls[0] === "BEGIN");
  assert.ok(calls.some((sql) => sql.includes("INSERT INTO birth_place_references")));
  assert.ok(calls.includes("ROLLBACK"));
  assert.ok(!calls.includes("COMMIT"));
  assert.equal(released, true);
});

test("rolls back candidate insertion when its audit record cannot be written", async () => {
  const calls: string[] = [];
  let released = false;
  const auditFailure = new Error("audit storage unavailable");
  const client = {
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes("INSERT INTO birth_place_references")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000001" }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO audit_logs")) throw auditFailure;
      return { rows: [], rowCount: 1 };
    },
    release: () => { released = true; },
  };
  const database = { getPool: () => ({ connect: async () => client }) } as never;
  const service = new BirthLocationAdminService(database);

  await assert.rejects(
    () => service.submit("admin-user-id", { ...place, sourceEvidenceUrl: "https://lgdirectory.gov.in/example" }),
    (error: unknown) => error === auditFailure,
  );
  assert.ok(calls.includes("BEGIN"));
  assert.ok(calls.some((sql) => sql.includes("INSERT INTO birth_place_references")));
  assert.ok(calls.some((sql) => sql.includes("INSERT INTO audit_logs")));
  assert.ok(calls.includes("ROLLBACK"));
  assert.ok(!calls.includes("COMMIT"));
  assert.equal(released, true);
});


test("rolls back location verification when its audit record cannot be written", async () => {
  const calls: string[] = [];
  let released = false;
  const auditFailure = new Error("verification audit storage unavailable");
  const client = {
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes("UPDATE birth_place_references")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000001", locality_name: "Jaipur", subdistrict_name: "Sanganer", district_name: "Jaipur", state_province_name: "Rajasthan", country_name: "India" }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO audit_logs")) throw auditFailure;
      return { rows: [], rowCount: 1 };
    },
    release: () => { released = true; },
  };
  const database = { getPool: () => ({ connect: async () => client }) } as never;
  const service = new BirthLocationAdminService(database);

  await assert.rejects(
    () => service.verify("super-admin-id", "00000000-0000-4000-8000-000000000001", {
      verificationNotes: "Independent source, coordinates and timezone were checked.",
      verificationChecks: { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, timeZone: true },
    }),
    (error: unknown) => error === auditFailure,
  );
  assert.ok(calls.includes("BEGIN"));
  assert.ok(calls.some((sql) => sql.includes("UPDATE birth_place_references")));
  assert.ok(calls.some((sql) => sql.includes("INSERT INTO audit_logs")));
  assert.ok(calls.includes("ROLLBACK"));
  assert.ok(!calls.includes("COMMIT"));
  assert.equal(released, true);
});

test("batch candidate submission is bounded and reports per-row partial outcomes", async () => {
  const service = new BirthLocationAdminService({} as never);
  const calls: unknown[][] = [];
  service.submit = async (actorId: string, candidate: never) => {
    calls.push([actorId, candidate]);
    if ((candidate as unknown as { fail?: boolean }).fail) throw new BadRequestException("invalid candidate");
    return { id: "pending-id", verificationStatus: "pending", displayLabel: "Jaipur, Rajasthan, India" };
  };
  const result = await service.submitBatch("admin-1", [
    { localityName: "Jaipur" },
    { fail: true },
    null,
    { localityName: "Jodhpur" },
  ]);
  assert.deepEqual({ total: result.total, submitted: result.submitted, failed: result.failed }, {
    total: 4, submitted: 2, failed: 2,
  });
  assert.deepEqual(result.results.map((row) => row.status), ["submitted", "failed", "failed", "submitted"]);
  assert.equal(result.results[1].message, "invalid candidate");
  assert.equal(result.results[2].message, "Candidate must be a JSON object.");
  assert.equal(calls.length, 3);
  await assert.rejects(() => service.submitBatch("admin-1", []), /between 1 and 100/);
  await assert.rejects(() => service.submitBatch("admin-1", Array.from({ length: 101 }, () => ({}))), /between 1 and 100/);
});

test("batch candidate submission aborts on unexpected infrastructure errors", async () => {
  const service = new BirthLocationAdminService({} as never);
  const databaseFailure = new InternalServerErrorException("database connection lost");
  let attempts = 0;
  service.submit = async () => {
    attempts++;
    throw databaseFailure;
  };
  await assert.rejects(
    () => service.submitBatch("admin-1", [{ localityName: "Jaipur" }, { localityName: "Jodhpur" }]),
    (error: unknown) => error === databaseFailure,
  );
  assert.equal(attempts, 1, "the batch must stop immediately after an infrastructure failure");
});
