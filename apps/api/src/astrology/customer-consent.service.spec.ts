import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { CustomerConsentService } from "./customer-consent.service";

function harness(practitionerActive = true, customerActive = true) {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const client = {
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      if (sql.includes("FROM users WHERE id::text = $1")) {
        return { rowCount: customerActive ? 1 : 0, rows: customerActive ? [{}] : [] };
      }
      if (sql.includes("JOIN pandit_profiles") || sql.includes("JOIN jyotishi_profiles")) {
        return { rowCount: practitionerActive ? 1 : 0, rows: practitionerActive ? [{}] : [] };
      }
      if (sql.includes("RETURNING practitioner_id")) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [] };
    },
    release: () => undefined,
  };
  const database: any = {
    getPool: () => ({ connect: async () => client }),
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      if (sql.includes("FROM users WHERE id::text = $1")) {
        return { rowCount: customerActive ? 1 : 0, rows: customerActive ? [{}] : [] };
      }
      if (sql.includes("FROM astrology_customer_consents c") && !practitionerActive) {
        return { rowCount: 0, rows: [] };
      }
      return { rowCount: 1, rows: [{}] };
    },
  };
  return { service: new CustomerConsentService(database), calls };
}

test("only the authenticated customer can grant consent for their own account", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.grantConsent({
    actor: { id: "someone-else", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    scopes: ["kundli:read"], purpose: "Requested chart consultation",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("refuses consent when the target practitioner is not verified and active", async () => {
  const { service, calls } = harness(false);
  await assert.rejects(() => service.grantConsent({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    scopes: ["kundli:read"], purpose: "Requested chart consultation",
  }), /Verified and active practitioner account was not found/);
  assert.equal(calls.some(call => call.sql.includes("INSERT INTO astrology_customer_consents")), false);
  assert.equal(calls[calls.length - 1].sql, "ROLLBACK");
});

test("grant writes consent and audit atomically in one transaction", async () => {
  const { service, calls } = harness();
  const result = await service.grantConsent({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    resourceId: "chart-1", scopes: ["kundli:read"], purpose: "Requested chart consultation",
  });
  assert.equal(result.status, "granted");
  assert.ok(calls.some(call => call.sql.includes("INSERT INTO astrology_customer_consents")));
  assert.ok(calls.some(call => call.sql.includes("INSERT INTO astrology_consent_audit_events")));
  assert.equal(calls[0].sql, "BEGIN");
  assert.equal(calls[calls.length - 1].sql, "COMMIT");
});

test("rejects broad or mismatched consent scopes", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.grantConsent({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    scopes: ["kundli:read", "prediction:read"], purpose: "Requested chart consultation",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("does not let customer access pass without persisted resource ownership verification", async () => {
  const { service, calls } = harness();
  const allowed = await service.hasAccess({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    resourceType: "kundli", resourceId: "chart-1", requiredScope: "kundli:read",
  });
  assert.equal(allowed, false);
  assert.ok(calls.some(call => call.values?.includes("access_denied")));
});

test("allows customer self-access only while the authenticated customer account is active", async () => {
  const { service, calls } = harness();
  const allowed = await service.hasAccess({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    resourceType: "kundli", resourceId: "chart-1", requiredScope: "kundli:read",
    verifiedResourceOwnerId: "customer-1",
  });
  assert.equal(allowed, true);
  const accountCheck = calls.find(call => call.sql.includes("FROM users WHERE id::text = $1"));
  assert.ok(accountCheck);
  assert.deepEqual(accountCheck?.values, ["customer-1"]);
});

test("denies customer self-access when the authenticated customer account is inactive", async () => {
  const { service, calls } = harness(true, false);
  const allowed = await service.hasAccess({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    resourceType: "kundli", resourceId: "chart-1", requiredScope: "kundli:read",
    verifiedResourceOwnerId: "customer-1",
  });
  assert.equal(allowed, false);
  assert.ok(calls.some(call => call.values?.includes("access_denied")));
});

test("denies practitioner access until the persisted resource owner is verified", async () => {
  const { service } = harness();
  const allowed = await service.hasAccess({
    actor: { id: "pandit-1", role: "pandit" }, customerId: "customer-1",
    practitionerRole: "pandit", resourceType: "kundli", resourceId: "chart-1",
    requiredScope: "kundli:read",
  });
  assert.equal(allowed, false);
});

test("lists only the authenticated customer's consent records and computes current status", async () => {
  const { service, calls } = harness();
  const result = await service.listCustomerConsents("customer-1");
  assert.deepEqual(result, [{}]); // harness returns a database row for read queries
  const query = calls.find(call => call.sql.includes("FROM astrology_customer_consents"));
  assert.ok(query);
  assert.match(query!.sql, /WHERE customer_id = \$1/);
  assert.deepEqual(query!.values, ["customer-1"]);
  assert.ok(query!.sql.includes("is_current"));
});

test("refuses to list consent without a customer identity", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.listCustomerConsents(""), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("assigned customer listing is scoped to authenticated practitioner and active consent", async () => {
  const { service, calls } = harness();
  const result = await service.listAssignedCustomersForPractitioner({
    actor: { id: "pandit-1", role: "pandit" }, practitionerRole: "pandit",
  });
  assert.deepEqual(result, [{}]);
  const query = calls.find(call => call.sql.includes("FROM astrology_practitioner_assignments a"));
  assert.ok(query);
  assert.match(query!.sql, /a\.practitioner_id = \$1/);
  assert.match(query!.sql, /c\.status = 'granted'/);
  assert.match(query!.sql, /c\.revoked_at_utc IS NULL/);
  assert.match(query!.sql, /customer_account\.status = 'active'/);
  assert.match(query!.sql, /cardinality\(c\.scopes\) = 1/);
  assert.match(query!.sql, /c\.scopes\[1\] = CASE c\.resource_type/);
  assert.match(query!.sql, /a\.ended_at_utc IS NULL/);
  assert.match(query!.sql, /a\.assigned_at_utc <= now\(\)/);
  assert.match(query!.sql, /COALESCE\(a\.resource_id, c\.resource_id\) AS resource_id/);
  assert.match(query!.sql, /a\.resource_id IS NULL OR c\.resource_id IS NULL OR a\.resource_id = c\.resource_id/);
  for (const privateField of ["phone", "email", "birth_date", "birth_time", "birth_place", "address"]) {
    assert.equal(query!.sql.toLowerCase().includes(privateField), false, `query must not expose ${privateField}`);
  }
  assert.deepEqual(query!.values, ["pandit-1", "pandit"]);
});

test("assigned customer listing rejects role/session mismatch", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.listAssignedCustomersForPractitioner({
    actor: { id: "pandit-1", role: "pandit" }, practitionerRole: "jyotishi",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});


test("practitioner access is denied when their account/profile is no longer active", async () => {
  const { service } = harness(false);
  const allowed = await service.hasAccess({
    actor: { id: "pandit-1", role: "pandit" }, customerId: "customer-1",
    practitionerRole: "pandit", resourceType: "kundli", resourceId: "chart-1",
    requiredScope: "kundli:read", verifiedResourceOwnerId: "customer-1",
  });
  assert.equal(allowed, false);
});

test("practitioner access query requires an assignment that is already effective", async () => {
  const { service, calls } = harness();
  await service.hasAccess({
    actor: { id: "pandit-1", role: "pandit" }, customerId: "customer-1",
    practitionerRole: "pandit", resourceType: "kundli", resourceId: "chart-1",
    requiredScope: "kundli:read", verifiedResourceOwnerId: "customer-1",
  });
  const query = calls.find(call => call.sql.includes("FROM astrology_customer_consents c"));
  assert.ok(query);
  assert.match(query!.sql, /a\.assigned_at_utc <= \$7/);
  assert.match(query!.sql, /customer_account\.status = 'active'/);
  assert.match(query!.sql, /cardinality\(c\.scopes\)=1 AND c\.scopes\[1\]=\$6/);
  assert.match(query!.sql, /a\.resource_id IS NULL OR a\.resource_id\s*=\s*\$5/);
  assert.match(query!.sql, /c\.resource_id IS NULL OR c\.resource_id\s*=\s*\$5/);
  assert.deepEqual(query!.values?.slice(0, 6), ["customer-1", "pandit-1", "pandit", "kundli", "chart-1", "kundli:read"]);
  assert.equal(typeof query!.values?.[6], "string");
  assert.ok(Number.isFinite(Date.parse(query!.values?.[6] as string)));
});

test("rejects malformed resource IDs before opening a database transaction", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.createAssignment({
    actor: { id: "admin-1", role: "admin" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    resourceId: { unexpected: "object" } as any, reason: "Approved assignment",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("rejects unsupported runtime resource and practitioner role values", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.createAssignment({
    actor: { id: "admin-1", role: "admin" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "admin" as any, resourceType: "kundli",
    reason: "Approved assignment",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("rejects blank or oversized purpose before creating consent", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.grantConsent({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    scopes: ["kundli:read"], purpose: "x".repeat(501),
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("rejects malformed consent resource IDs before writing", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.grantConsent({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    resourceId: "" as any, scopes: ["kundli:read"], purpose: "Requested consultation",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});


test("rejects an empty consent expiry instead of treating it as no expiry", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.grantConsent({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    scopes: ["kundli:read"], purpose: "Requested consultation", expiresAtUtc: "",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("normalizes customer ID before listing consent records", async () => {
  const { service, calls } = harness();
  await service.listCustomerConsents(" customer-1 ");
  const query = calls.find(call => call.sql.includes("FROM astrology_customer_consents"));
  assert.deepEqual(query?.values, ["customer-1"]);
});


test("rejects invalid runtime resource type before querying or auditing", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.hasAccess({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    resourceType: "unknown" as any, resourceId: "resource-1",
    requiredScope: undefined as any, verifiedResourceOwnerId: "customer-1",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("rejects missing runtime scope before authorization", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.hasAccess({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    resourceType: "kundli", resourceId: "chart-1",
    requiredScope: undefined as any, verifiedResourceOwnerId: "customer-1",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});

test("rejects practitioner role mismatch before querying consent", async () => {
  const { service, calls } = harness();
  await assert.rejects(() => service.hasAccess({
    actor: { id: "pandit-1", role: "pandit" }, customerId: "customer-1",
    practitionerRole: "jyotishi", resourceType: "kundli", resourceId: "chart-1",
    requiredScope: "kundli:read", verifiedResourceOwnerId: "customer-1",
  }), ForbiddenException);
  assert.equal(calls.length, 0);
});


test("rejects blank or oversized caller-supplied correlation IDs before database writes", async () => {
  for (const correlationId of ["   ", "x".repeat(129)]) {
    const { service, calls } = harness();
    await assert.rejects(() => service.grantConsent({
      actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
      practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
      scopes: ["kundli:read"], purpose: "Requested consultation", correlationId,
    }), ForbiddenException);
    assert.equal(calls.length, 0);
  }
});


test("validates correlation IDs before revoke, assignment and access database operations", async () => {
  const invalid = "x".repeat(129);
  {
    const { service, calls } = harness();
    await assert.rejects(() => service.revokeConsent({
      actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
      consentId: "consent-1", reason: "No longer needed", correlationId: invalid,
    }), ForbiddenException);
    assert.equal(calls.length, 0);
  }
  {
    const { service, calls } = harness();
    await assert.rejects(() => service.createAssignment({
      actor: { id: "admin-1", role: "admin" }, customerId: "customer-1",
      practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
      reason: "Approved assignment", correlationId: invalid,
    }), ForbiddenException);
    assert.equal(calls.length, 0);
  }
  {
    const { service, calls } = harness();
    await assert.rejects(() => service.hasAccess({
      actor: { id: "pandit-1", role: "pandit" }, customerId: "customer-1",
      practitionerRole: "pandit", resourceType: "kundli", resourceId: "chart-1",
      requiredScope: "kundli:read", verifiedResourceOwnerId: "customer-1", correlationId: invalid,
    }), ForbiddenException);
    assert.equal(calls.length, 0);
  }
});

test("administrator cannot assign a customer to an inactive or unverified practitioner", async () => {
  const { service, calls } = harness(false);
  await assert.rejects(() => service.createAssignment({
    actor: { id: "admin-1", role: "admin" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    reason: "Approved assignment",
  }), /Verified and active practitioner account was not found/);
  assert.ok(calls.some(call => call.sql.includes("FROM users u") && call.sql.includes("pandit_profiles")));
  assert.equal(calls.some(call => call.sql.includes("INSERT INTO astrology_practitioner_assignments")), false);
  assert.equal(calls[calls.length - 1].sql, "ROLLBACK");
});

test("assignment creation verifies the customer account is active before inserting", async () => {
  const { service, calls } = harness();
  await service.createAssignment({
    actor: { id: "admin-1", role: "admin" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    reason: "Approved assignment",
  });
  const customerCheck = calls.find(call => call.sql.includes("FROM users WHERE id::text = $1"));
  assert.ok(customerCheck);
  assert.match(customerCheck!.sql, /status = 'active'/);
  assert.ok(calls.some(call => call.sql.includes("INSERT INTO astrology_practitioner_assignments")));
});

test("refuses consent when the customer account is inactive", async () => {
  const { service, calls } = harness(true, false);
  await assert.rejects(() => service.grantConsent({
    actor: { id: "customer-1", role: "customer" }, customerId: "customer-1",
    practitionerId: "pandit-1", practitionerRole: "pandit", resourceType: "kundli",
    scopes: ["kundli:read"], purpose: "Requested chart consultation",
  }), /Active customer account was not found/);
  assert.equal(calls.some(call => call.sql.includes("INSERT INTO astrology_customer_consents")), false);
  assert.equal(calls[calls.length - 1].sql, "ROLLBACK");
});
