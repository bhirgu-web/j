import { strict as assert } from "node:assert";
import { after, test } from "node:test";
import { randomInt } from "node:crypto";
import { Pool } from "pg";
import { AuthService } from "./auth.service";
import { CustomerOtpService } from "./customer-otp.service";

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

test("address ownership query cannot delete another customer's address", { skip: !pool }, async () => {
  const client = await pool!.connect();
  try {
    await client.query("BEGIN");
    const role = await client.query<{ id: string }>("SELECT id FROM roles WHERE code='customer'");
    const createCustomer = async () => {
      const phone = `+91${randomInt(6000000000, 9999999999)}`;
      const user = await client.query<{ id: string }>(
        `INSERT INTO users(phone_e164,display_name,status,phone_verified_at)
         VALUES($1,'CI customer','active',now()) RETURNING id`, [phone],
      );
      await client.query("INSERT INTO user_roles(user_id,role_id) VALUES($1,$2)", [user.rows[0].id, role.rows[0].id]);
      const profile = await client.query<{ id: string }>(
        "INSERT INTO customer_profiles(user_id) VALUES($1) RETURNING id", [user.rows[0].id],
      );
      return { userId: user.rows[0].id, profileId: profile.rows[0].id };
    };
    const owner = await createCustomer();
    const other = await createCustomer();
    const address = await client.query<{ id: string }>(
      `INSERT INTO customer_addresses(customer_id,recipient_name,phone_e164,address_line1,state,city,pin_code,is_default)
       VALUES($1,'Owner','+919876543210','Test Road','Rajasthan','Jaipur','302001',true) RETURNING id`,
      [owner.profileId],
    );
    const denied = await client.query(
      `DELETE FROM customer_addresses a USING customer_profiles cp
       WHERE a.id=$1 AND a.customer_id=cp.id AND cp.user_id=$2 RETURNING a.id`,
      [address.rows[0].id, other.userId],
    );
    assert.equal(denied.rowCount, 0);
    const stillExists = await client.query("SELECT id FROM customer_addresses WHERE id=$1", [address.rows[0].id]);
    assert.equal(stillExists.rowCount, 1);
    const allowed = await client.query(
      `DELETE FROM customer_addresses a USING customer_profiles cp
       WHERE a.id=$1 AND a.customer_id=cp.id AND cp.user_id=$2 RETURNING a.id`,
      [address.rows[0].id, owner.userId],
    );
    assert.equal(allowed.rowCount, 1);
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
});

test("customer can replace the default address without leaving two defaults", { skip: !pool }, async () => {
  const client = await pool!.connect();
  try {
    await client.query("BEGIN");
    const phone = `+91${randomInt(6000000000, 9999999999)}`;
    const user = await client.query<{ id: string }>(
      `INSERT INTO users(phone_e164,display_name,status,phone_verified_at)
       VALUES($1,'CI customer','active',now()) RETURNING id`, [phone],
    );
    const profile = await client.query<{ id: string }>(
      "INSERT INTO customer_profiles(user_id) VALUES($1) RETURNING id", [user.rows[0].id],
    );
    const first = await client.query<{ id: string }>(
      `INSERT INTO customer_addresses(customer_id,recipient_name,phone_e164,address_line1,state,city,pin_code,is_default)
       VALUES($1,'First','+919876543210','First Road','Rajasthan','Jaipur','302001',true) RETURNING id`,
      [profile.rows[0].id],
    );
    await client.query("UPDATE customer_addresses SET is_default=false WHERE customer_id=$1", [profile.rows[0].id]);
    const second = await client.query<{ id: string }>(
      `INSERT INTO customer_addresses(customer_id,recipient_name,phone_e164,address_line1,state,city,pin_code,is_default)
       VALUES($1,'Second','+919876543210','Second Road','Rajasthan','Jaipur','302002',true) RETURNING id`,
      [profile.rows[0].id],
    );
    const defaults = await client.query<{ id: string }>(
      "SELECT id FROM customer_addresses WHERE customer_id=$1 AND is_default=true", [profile.rows[0].id],
    );
    assert.deepEqual(defaults.rows.map((row) => row.id), [second.rows[0].id]);
    assert.notEqual(first.rows[0].id, second.rows[0].id);
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
});

test("OTP challenge enforces five attempts and becomes unusable after consumption", { skip: !pool }, async () => {
  const client = await pool!.connect();
  try {
    await client.query("BEGIN");
    const phone = `+91${randomInt(6000000000, 9999999999)}`;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO customer_otp_challenges(phone_e164,otp_hash,expires_at,resend_after)
       VALUES($1,repeat('a',64),now()+interval '5 minutes',now()+interval '60 seconds') RETURNING id`,
      [phone],
    );
    for (let attempt = 1; attempt <= 5; attempt++) {
      await client.query("UPDATE customer_otp_challenges SET attempts=$1 WHERE id=$2", [attempt, inserted.rows[0].id]);
    }
    await client.query("SAVEPOINT invalid_attempt_check");
    await assert.rejects(
      client.query("UPDATE customer_otp_challenges SET attempts=6 WHERE id=$1", [inserted.rows[0].id]),
      (error: unknown) => (error as { code?: string }).code === "23514",
    );
    await client.query("ROLLBACK TO SAVEPOINT invalid_attempt_check");
    await client.query("RELEASE SAVEPOINT invalid_attempt_check");
    await client.query("UPDATE customer_otp_challenges SET consumed_at=now() WHERE id=$1", [inserted.rows[0].id]);
    const usable = await client.query(
      "SELECT id FROM customer_otp_challenges WHERE id=$1 AND consumed_at IS NULL AND expires_at>now() AND attempts<max_attempts",
      [inserted.rows[0].id],
    );
    assert.equal(usable.rowCount, 0);
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
});

test("expired OTP challenges are not eligible for verification", { skip: !pool }, async () => {
  const client = await pool!.connect();
  try {
    await client.query("BEGIN");
    const phone = `+91${randomInt(6000000000, 9999999999)}`;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO customer_otp_challenges(phone_e164,otp_hash,expires_at,resend_after)
       VALUES($1,repeat('b',64),now()-interval '1 second',now()) RETURNING id`,
      [phone],
    );
    const eligible = await client.query(
      "SELECT id FROM customer_otp_challenges WHERE id=$1 AND consumed_at IS NULL AND expires_at>now() AND attempts<max_attempts",
      [inserted.rows[0].id],
    );
    assert.equal(eligible.rowCount, 0);
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
});


test("customer OTP delivery, verification, session authentication and logout work end to end", { skip: !pool }, async () => {
  const originalFetch = globalThis.fetch;
  const envKeys = ["AUTH_TOKEN_SECRET", "OTP_HASH_SECRET", "MSG91_AUTH_KEY", "MSG91_OTP_TEMPLATE_ID"] as const;
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const phone = `+91${randomInt(6000000000, 9999999999)}`;
  const ip = "127.0.0.77";
  let deliveredOtp: string | null = null;
  let createdUserId: string | undefined;
  const secret = "ci-customer-auth-secret-that-is-at-least-32-characters";
  process.env.AUTH_TOKEN_SECRET = secret;
  process.env.OTP_HASH_SECRET = secret;
  process.env.MSG91_AUTH_KEY = "ci-msg91-auth-key";
  process.env.MSG91_OTP_TEMPLATE_ID = "ci-template-id";
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    deliveredOtp = url.searchParams.get("otp");
    return new Response(JSON.stringify({ type: "success" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const database = {
    getPool: () => pool!,
    query: (sql: string, params?: unknown[]) => pool!.query(sql, params),
  } as never;
  const auth = new AuthService(database);
  const otpService = new CustomerOtpService(database, auth);
  const keyedHash = (otpService as unknown as { keyedHash(value: string): string }).keyedHash.bind(otpService);

  try {
    const sent = await otpService.requestOtp(phone, ip);
    assert.equal(sent.success, true);
    assert.match(deliveredOtp ?? "", /^\d{6}$/);

    const incorrectOtp = deliveredOtp === "000000" ? "000001" : "000000";
    await assert.rejects(() => otpService.verifyOtp(phone, incorrectOtp));
    const attemptState = await pool!.query<{ attempts: number }>(
      "SELECT attempts FROM customer_otp_challenges WHERE phone_e164=$1 AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1",
      [phone],
    );
    assert.equal(Number(attemptState.rows[0]?.attempts), 1, "a failed OTP attempt must be persisted");

    const verified = await otpService.verifyOtp(phone, deliveredOtp!);
    createdUserId = verified.user.id;
    assert.equal(verified.user.phoneNumber, phone);
    assert.ok(verified.accessToken);

    const authenticated = await auth.authenticate(verified.accessToken);
    assert.equal(authenticated.id, createdUserId);
    assert.equal(authenticated.session_audience, "customer");
    assert.ok(authenticated.roles.includes("customer"));

    const loggedOut = await auth.logout(verified.accessToken);
    assert.equal(loggedOut.success, true);
    await assert.rejects(() => auth.authenticate(verified.accessToken));
  } finally {
    if (createdUserId) {
      await pool!.query("DELETE FROM auth_sessions WHERE user_id=$1", [createdUserId]);
      await pool!.query("DELETE FROM audit_logs WHERE actor_user_id=$1", [createdUserId]);
      await pool!.query("DELETE FROM customer_profiles WHERE user_id=$1", [createdUserId]);
      await pool!.query("DELETE FROM user_roles WHERE user_id=$1", [createdUserId]);
      await pool!.query("DELETE FROM users WHERE id=$1", [createdUserId]);
    }
    await pool!.query("DELETE FROM customer_otp_challenges WHERE phone_e164=$1", [phone]);
    await pool!.query(
      "DELETE FROM customer_otp_rate_limits WHERE rate_key IN ($1,$2)",
      [keyedHash(`phone:${phone}`), keyedHash(`ip:${ip}`)],
    );
    globalThis.fetch = originalFetch;
    for (const key of envKeys) {
      const value = previousEnv[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
