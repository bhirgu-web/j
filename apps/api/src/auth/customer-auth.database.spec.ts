import { strict as assert } from "node:assert";
import { after, test } from "node:test";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
const pool = connectionString ? new Pool({ connectionString, max: 2, ssl: process.env.DATABASE_SSL === "false" ? false : undefined }) : null;

after(async () => { await pool?.end(); });

test("customer auth schema supports OTP attempts, expiry and single-use state", { skip: !pool }, async () => {
  const result = await pool!.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema='public' AND table_name='customer_otp_challenges'`,
  );
  const columns = new Set(result.rows.map((row) => row.column_name));
  for (const column of ["otp_hash", "expires_at", "attempts", "max_attempts", "consumed_at", "resend_after"]) {
    assert.ok(columns.has(column), `missing customer_otp_challenges.${column}`);
  }
});

test("customer addresses enforce one default address per customer", { skip: !pool }, async () => {
  const client = await pool!.connect();
  try {
    await client.query("BEGIN");
    const suffix = crypto.randomUUID();
    const user = await client.query<{ id: string }>(
      `INSERT INTO users(phone_e164,display_name,status,phone_verified_at)
       VALUES($1,'CI customer','active',now()) RETURNING id`,
      [`+91${String(Math.floor(6000000000 + Math.random() * 3999999999))}`],
    );
    const role = await client.query<{ id: string }>("SELECT id FROM roles WHERE code='customer'");
    await client.query("INSERT INTO user_roles(user_id,role_id) VALUES($1,$2)", [user.rows[0].id, role.rows[0].id]);
    const profile = await client.query<{ id: string }>("INSERT INTO customer_profiles(user_id) VALUES($1) RETURNING id", [user.rows[0].id]);
    const addressValues = [profile.rows[0].id, "घर", "CI Recipient", "+919876543210", "Test Road", "Rajasthan", "Jaipur", "302001"];
    await client.query(
      `INSERT INTO customer_addresses(customer_id,label,recipient_name,phone_e164,address_line1,state,city,pin_code,is_default)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,true)`, addressValues,
    );
    await assert.rejects(
      client.query(
        `INSERT INTO customer_addresses(customer_id,label,recipient_name,phone_e164,address_line1,state,city,pin_code,is_default)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,true)`, addressValues,
      ),
      (error: unknown) => (error as { code?: string }).code === "23505",
    );
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
});

test("customer OTP rate-limit schema has an update timestamp index", { skip: !pool }, async () => {
  const result = await pool!.query<{ indexname: string }>(
    "SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename='customer_otp_rate_limits'",
  );
  assert.ok(result.rows.some((row) => row.indexname === "customer_otp_rate_limits_updated_at_idx"));
});
