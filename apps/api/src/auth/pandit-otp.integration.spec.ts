import { strict as assert } from "node:assert";
import { createHmac, randomInt } from "node:crypto";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { PanditService } from "../pandits/pandit.service";
import { AuthService } from "./auth.service";
import { PanditOtpService } from "./pandit-otp.service";

test("Pandit OTP verification persists attempts, enforces role isolation, creates a session, and completes application onboarding", { skip: !process.env.DATABASE_URL }, async () => {
  assert.ok(process.env.OTP_HASH_SECRET && process.env.OTP_HASH_SECRET.length >= 32, "CI must provide a dedicated OTP test secret");
  const db = new DatabaseService();
  const auth = new AuthService(db);
  const otp = new PanditOtpService(db, auth);
  const pandits = new PanditService(db);
  const suffix = String(randomInt(100000000, 999999999));
  const panditPhone = `+919${suffix}`;
  const customerPhone = `+918${suffix}`;
  const expiredPhone = `+917${suffix}`;
  const concurrentPhone = `+916${suffix}`;
  const attemptsPhone = `+91${String(randomInt(6000000000, 9999999999))}`;
  const panditCode = "482615";
  const customerCode = "739204";
  const expiredCode = "165839";
  const concurrentCode = "593817";
  const attemptsCode = "827361";
  const digest = (phone: string, code: string) => createHmac("sha256", process.env.OTP_HASH_SECRET!).update(`${phone}:${code}`).digest("hex");
  const addChallenge = async (phone: string, code: string, expired = false) => {
    await db.query(
      `INSERT INTO pandit_otp_challenges(phone_e164,otp_hash,expires_at,resend_after,request_ip_hash)
       VALUES($1,$2,${expired ? "now()-interval '1 minute'" : "now()+interval '5 minutes'"},now()+interval '60 seconds',$3)`,
      [phone, digest(phone, code), "integration-test-ip-hash"],
    );
  };
  try {
    await addChallenge(panditPhone, panditCode);
    await addChallenge(customerPhone, customerCode);
    await addChallenge(expiredPhone, expiredCode, true);
    await addChallenge(concurrentPhone, concurrentCode);
    await addChallenge(attemptsPhone, attemptsCode);

    await assert.rejects(() => otp.verifyOtp(panditPhone, "000000"));
    const attempts = await db.query<{ attempts: number }>("SELECT attempts FROM pandit_otp_challenges WHERE phone_e164=$1", [panditPhone]);
    assert.equal(Number(attempts.rows[0].attempts), 1, "wrong OTP attempt must persist in PostgreSQL");

    await assert.rejects(() => otp.verifyOtp(expiredPhone, expiredCode));
    const expired = await db.query<{ consumed_at: Date | null }>("SELECT consumed_at FROM pandit_otp_challenges WHERE phone_e164=$1", [expiredPhone]);
    assert.equal(expired.rows[0].consumed_at, null, "expired OTP must not be consumed as a valid login");

    const customer = await db.query<{ id: string }>(
      "INSERT INTO users(phone_e164,display_name,status,phone_verified_at) VALUES($1,'Existing Customer','active',now()) RETURNING id",
      [customerPhone],
    );
    const customerRole = await db.query<{ id: string }>("SELECT id FROM roles WHERE code='customer'");
    await db.query("INSERT INTO user_roles(user_id,role_id) VALUES($1,$2)", [customer.rows[0].id, customerRole.rows[0].id]);
    await assert.rejects(() => otp.verifyOtp(customerPhone, customerCode));
    const customerChallenge = await db.query<{ consumed_at: Date | null }>("SELECT consumed_at FROM pandit_otp_challenges WHERE phone_e164=$1", [customerPhone]);
    assert.equal(customerChallenge.rows[0].consumed_at, null, "a customer account must not be converted through Pandit OTP");

    const verified = await otp.verifyOtp(panditPhone, panditCode);
    assert.equal(verified.success, true);
    assert.ok(verified.accessToken);
    const session = await auth.authenticate(verified.accessToken);
    assert.equal(session.session_audience, "pandit");
    assert.deepEqual(session.roles, ["pandit"]);

    const beforeApplication = await db.query("SELECT id FROM pandit_profiles WHERE user_id=$1", [session.id]);
    assert.equal(beforeApplication.rowCount, 0, "OTP registration must not silently create an incomplete application profile");
    await assert.rejects(() => otp.verifyOtp(panditPhone, panditCode), "a consumed OTP must not be replayable");

    // Five wrong attempts are persisted; a sixth request must not increment beyond the limit.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await assert.rejects(() => otp.verifyOtp(attemptsPhone, "000000"));
    }
    await assert.rejects(() => otp.verifyOtp(attemptsPhone, "000000"));
    const cappedAttempts = await db.query<{ attempts: number }>(
      "SELECT attempts FROM pandit_otp_challenges WHERE phone_e164=$1",
      [attemptsPhone],
    );
    assert.equal(Number(cappedAttempts.rows[0].attempts), 5);

    // Two simultaneous submissions of one challenge must never create two sessions.
    const concurrentResults = await Promise.allSettled([
      otp.verifyOtp(concurrentPhone, concurrentCode),
      otp.verifyOtp(concurrentPhone, concurrentCode),
    ]);
    assert.equal(concurrentResults.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(concurrentResults.filter((result) => result.status === "rejected").length, 1);

    const application = await pandits.submitApplication(session.id, {
      publicName: "Integration Pandit",
      legalName: "Integration Test Pandit",
      phoneE164: panditPhone,
      experienceYears: 2,
      qualifications: ["Acharya"],
      languages: ["hi"],
      address: { state: "Rajasthan", district: "Jaipur", city: "Jaipur", pinCode: "302001" },
      serviceAreas: [{ stateCode: "RJ", district: "Jaipur", city: "Jaipur", pinCode: "302001", offersOffline: false }],
    });
    assert.equal(application.verificationStatus, "applied");
    const saved = await db.query<{ verification_status: string }>("SELECT verification_status FROM pandit_profiles WHERE user_id=$1", [session.id]);
    assert.equal(saved.rows[0].verification_status, "applied", "new Pandit must remain unverified after application submission");
  } finally {
    await db.query("DELETE FROM pandit_profiles WHERE user_id IN (SELECT id FROM users WHERE phone_e164 = ANY($1::text[]))", [[panditPhone, customerPhone, expiredPhone, concurrentPhone, attemptsPhone]]).catch(() => undefined);
    await db.query("DELETE FROM users WHERE phone_e164 = ANY($1::text[])", [[panditPhone, customerPhone, expiredPhone, concurrentPhone, attemptsPhone]]).catch(() => undefined);
    await db.query("DELETE FROM pandit_otp_challenges WHERE phone_e164 = ANY($1::text[])", [[panditPhone, customerPhone, expiredPhone, concurrentPhone, attemptsPhone]]).catch(() => undefined);
    await db.onModuleDestroy();
  }
});
