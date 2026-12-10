import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { BookingProviderIdentityService, resolveBookingProvider } from "./booking-provider-identity.service";

const base = {
  booking_id: "11111111-1111-4111-8111-111111111111",
  provider_type: "pandit" as "pandit" | "jyotishi" | null,
  pandit_profile_id: "22222222-2222-4222-8222-222222222222",
  pandit_user_id: "33333333-3333-4333-8333-333333333333",
  pandit_status: "active",
  jyotishi_profile_id: null as string | null,
  jyotishi_user_id: null as string | null,
  jyotishi_status: null as string | null,
};

test("resolves a Pandit booking to its exact owner", () => {
  assert.deepEqual(resolveBookingProvider(base), {
    providerType: "pandit", profileId: base.pandit_profile_id, userId: base.pandit_user_id, status: "active",
  });
});

test("resolves a Jyotishi booking to its exact owner without interpreting Pandit IDs", () => {
  const row = {
    ...base, provider_type: "jyotishi" as const, pandit_profile_id: null, pandit_user_id: null, pandit_status: null,
    jyotishi_profile_id: "44444444-4444-4444-8444-444444444444",
    jyotishi_user_id: "55555555-5555-4555-8555-555555555555", jyotishi_status: "active",
  };
  assert.deepEqual(resolveBookingProvider(row), {
    providerType: "jyotishi", profileId: row.jyotishi_profile_id, userId: row.jyotishi_user_id, status: "active",
  });
});

test("returns null only for a general booking with no professional owner", () => {
  assert.equal(resolveBookingProvider({
    ...base, provider_type: null, pandit_profile_id: null, pandit_user_id: null, pandit_status: null,
  }), null);
});

test("fails closed for mixed or incomplete provider identity", () => {
  assert.throws(() => resolveBookingProvider({
    ...base, jyotishi_profile_id: "44444444-4444-4444-8444-444444444444",
  }), ConflictException);
  assert.throws(() => resolveBookingProvider({
    ...base, provider_type: "jyotishi", pandit_profile_id: null, pandit_user_id: null, pandit_status: null,
  }), ConflictException);
});

test("loads provider identity by explicit booking ID and rejects missing bookings", async () => {
  let sql = "";
  let values: unknown[] = [];
  const db = {
    query: async (query: string, params: unknown[]) => {
      sql = query; values = params;
      return { rows: [{ ...base }], rowCount: 1 };
    },
  };
  const service = new BookingProviderIdentityService(db as unknown as DatabaseService);
  const identity = await service.getForBooking(base.booking_id);
  assert.equal(identity?.providerType, "pandit");
  assert.equal(values[0], base.booking_id);
  assert.match(sql, /LEFT JOIN jyotishi_profiles/);

  const missing = new BookingProviderIdentityService({
    query: async () => ({ rows: [], rowCount: 0 }),
  } as unknown as DatabaseService);
  await assert.rejects(() => missing.getForBooking(base.booking_id), NotFoundException);
});
