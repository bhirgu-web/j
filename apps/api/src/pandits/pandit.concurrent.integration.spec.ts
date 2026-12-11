import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { Pool } from "pg";
import { PanditService } from "./pandit.service";

/**
 * Runs only after the disposable CI database has had all migrations applied.
 * Uses the real PanditService and independent PostgreSQL pool connections.
 */
const databaseUrl = process.env.DATABASE_URL;
const integration = Boolean(databaseUrl);
const pool = integration ? new Pool({ connectionString: databaseUrl, max: 8, ssl: process.env.DATABASE_SSL === "false" ? false : undefined }) : null;
const service = pool ? new PanditService({ getPool: () => pool } as never) : null;
after(async () => { await pool?.end(); });

function upcomingSlot() {
  const now = new Date();
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(now.getTime() + 10 * 86400000));
  const proposed = new Date(`${local}T10:00:00+05:30`);
  const weekdayName = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", weekday: "short" }).format(proposed);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekdayName);
  return { proposed, weekday };
}

async function seedFixture() {
  assert.ok(pool);
  const suffix = randomUUID();
  const customerA = randomUUID(), customerB = randomUUID(), panditUser = randomUUID();
  const profileId = randomUUID(), categoryId = randomUUID(), serviceId = randomUUID();
  await pool.query(
    "INSERT INTO users(id,email,display_name,status) VALUES ($1,$2,'Concurrency Customer A','active'),($3,$4,'Concurrency Customer B','active'),($5,$6,'Concurrency Pandit','active')",
    [customerA, `customer-a-${suffix}@integration.invalid`, customerB, `customer-b-${suffix}@integration.invalid`, panditUser, `pandit-${suffix}@integration.invalid`],
  );
  await pool.query("INSERT INTO pandit_profiles(id,user_id,public_name,verification_status) VALUES($1,$2,'Concurrency Pandit','active')", [profileId, panditUser]);
  await pool.query("INSERT INTO service_categories(id,name,slug) VALUES($1,'Integration Test',$2)", [categoryId, `integration-test-${suffix}`]);
  await pool.query(
    "INSERT INTO services(id,category_id,slug,name,description,delivery_mode,base_price_paise,duration_minutes,is_published) VALUES($1,$2,$3,'Concurrency Consultation','Integration-only service','online',10000,30,true)",
    [serviceId, categoryId, `integration-${suffix}`],
  );
  const { proposed, weekday } = upcomingSlot();
  await pool.query(
    "INSERT INTO pandit_availability_rules(pandit_profile_id,weekday,start_time,end_time,timezone,is_active) VALUES($1,$2,'09:00','18:00','Asia/Kolkata',true)",
    [profileId, weekday],
  );
  return { customerA, customerB, panditUser, profileId, serviceId, proposed };
}

async function insertBooking(f: Awaited<ReturnType<typeof seedFixture>>, customerId: string, bookingNumber: string, scheduledAt: Date, status: string) {
  assert.ok(pool);
  const id = randomUUID();
  await pool.query(
    `INSERT INTO bookings(id,booking_number,customer_id,pandit_profile_id,service_id,status,delivery_mode,scheduled_at,amount_paise,provider_type,consultation_mode,slot_duration_minutes,provider_timezone)
     VALUES($1,$2,$3,$4,$5,$6,'online',$7,10000,'pandit','video',30,'Asia/Kolkata')`,
    [id, bookingNumber, customerId, f.profileId, f.serviceId, status, scheduledAt],
  );
  return id;
}

async function cleanup(ids: { bookingIds: string[]; profileId: string; userIds: string[]; serviceId: string; categoryId: string }) {
  assert.ok(pool);
  if (ids.bookingIds.length) {
    await pool.query("DELETE FROM consultation_reschedule_requests WHERE booking_id=ANY($1::uuid[])", [ids.bookingIds]);
    await pool.query("DELETE FROM consultation_booking_notifications WHERE booking_id=ANY($1::uuid[])", [ids.bookingIds]);
    await pool.query("DELETE FROM bookings WHERE id=ANY($1::uuid[])", [ids.bookingIds]);
  }
  await pool.query("DELETE FROM pandit_availability_rules WHERE pandit_profile_id=$1", [ids.profileId]);
  await pool.query("DELETE FROM pandit_profiles WHERE id=$1", [ids.profileId]);
  await pool.query("DELETE FROM services WHERE id=$1", [ids.serviceId]);
  await pool.query("DELETE FROM service_categories WHERE id=$1", [ids.categoryId]);
  await pool.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [ids.userIds]);
}

test("PostgreSQL serializes simultaneous acceptance of the same Pandit slot", { skip: !integration }, async () => {
  assert.ok(pool && service);
  const f = await seedFixture();
  const bookingIds: string[] = [];
  try {
    bookingIds.push(await insertBooking(f, f.customerA, `IT-A-${randomUUID()}`, f.proposed, "requested"));
    bookingIds.push(await insertBooking(f, f.customerB, `IT-B-${randomUUID()}`, f.proposed, "requested"));
    const results = await Promise.allSettled(bookingIds.map((id) => service.respondToConsultationBooking(f.panditUser, id, { decision: "accept" })));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1, "exactly one simultaneous acceptance must succeed");
    assert.equal(results.filter((r) => r.status === "rejected").length, 1, "the overlapping acceptance must be rejected");
    const statuses = await pool.query("SELECT status FROM bookings WHERE id=ANY($1::uuid[])", [bookingIds]);
    assert.deepEqual(statuses.rows.map((r) => r.status).sort(), ["accepted", "requested"]);
  } finally {
    await cleanup({ bookingIds, profileId: f.profileId, userIds: [f.customerA, f.customerB, f.panditUser], serviceId: f.serviceId, categoryId: (await pool.query("SELECT category_id FROM services WHERE id=$1", [f.serviceId])).rows[0]?.category_id });
  }
});

test("PostgreSQL serializes simultaneous reschedules into one available slot", { skip: !integration }, async () => {
  assert.ok(pool && service);
  const f = await seedFixture();
  const bookingIds: string[] = [];
  try {
    const oldTime = new Date(f.proposed.getTime() + 2 * 86400000);
    bookingIds.push(await insertBooking(f, f.customerA, `IT-R-A-${randomUUID()}`, oldTime, "accepted"));
    bookingIds.push(await insertBooking(f, f.customerB, `IT-R-B-${randomUUID()}`, new Date(oldTime.getTime() + 86400000), "accepted"));
    const requestIds = [randomUUID(), randomUUID()];
    await pool.query(
      "INSERT INTO consultation_reschedule_requests(id,booking_id,requested_by_user_id,requested_by_role,previous_scheduled_at,proposed_scheduled_at,status) VALUES($1,$2,$3,'customer',$4,$6,'pending'),($5,$7,$8,'customer',$9,$6,'pending')",
      [requestIds[0], bookingIds[0], f.customerA, oldTime, requestIds[1], f.proposed, bookingIds[1], f.customerB, new Date(oldTime.getTime() + 86400000)],
    );
    const results = await Promise.allSettled(requestIds.map((id) => service.respondToRescheduleRequest(f.panditUser, id, { decision: "accept" })));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1, "exactly one simultaneous reschedule must succeed");
    assert.equal(results.filter((r) => r.status === "rejected").length, 1, "the overlapping reschedule must be rejected");
    const moved = await pool.query("SELECT count(*)::int AS count FROM bookings WHERE id=ANY($1::uuid[]) AND scheduled_at=$2", [bookingIds, f.proposed]);
    assert.equal(moved.rows[0].count, 1, "only one booking may occupy the contested slot");
  } finally {
    const category = await pool.query("SELECT category_id FROM services WHERE id=$1", [f.serviceId]);
    await cleanup({ bookingIds, profileId: f.profileId, userIds: [f.customerA, f.customerB, f.panditUser], serviceId: f.serviceId, categoryId: category.rows[0]?.category_id });
  }
});
