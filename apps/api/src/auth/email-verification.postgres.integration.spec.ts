import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { Pool } from "pg";
import { DatabaseService } from "../database/database.service";
import { EmailVerificationService } from "./email-verification.service";

test("email verification token lifecycle is atomic and persistent in PostgreSQL", {
  skip: !process.env.TEST_DATABASE_URL,
  timeout: 120_000,
}, async () => {
  const connectionString = process.env.TEST_DATABASE_URL!;
  const adminPool = new Pool({ connectionString });
  const schema = `kpf_email_verify_it_${randomBytes(6).toString("hex")}`;
  await adminPool.query(`CREATE SCHEMA "${schema}"`);
  const pool = new Pool({
    connectionString,
    options: `-c search_path=${schema}`,
    max: 6,
  });

  try {
    await pool.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email text NOT NULL,
        status text NOT NULL,
        email_verified_at timestamptz
      )
    `);
    const migration = readFileSync(
      join(__dirname, "../../database/migrations/007_email_verification_tokens.sql"),
      "utf8",
    );
    await pool.query(migration);

    const database = {
      query: (sql: string, values?: unknown[]) => pool.query(sql, values as never[] | undefined),
    } as unknown as DatabaseService;
    const service = new EmailVerificationService(database);
    const addUser = async (status = "active") => {
      const id = randomUUID();
      const email = `${id}@example.test`;
      await pool.query(
        "INSERT INTO users (id, email, status) VALUES ($1, $2, $3)",
        [id, email, status],
      );
      return { id, email };
    };

    const validUser = await addUser();
    const rawToken = await service.issue(validUser.id, validUser.email);
    assert.ok(rawToken);
    const stored = await pool.query(
      "SELECT token_hash, expires_at, consumed_at FROM email_verification_tokens WHERE user_id = $1",
      [validUser.id],
    );
    assert.equal(stored.rows.length, 1);
    assert.equal(
      stored.rows[0].token_hash,
      createHash("sha256").update(rawToken).digest("hex"),
    );
    assert.notEqual(stored.rows[0].token_hash, rawToken);
    assert.ok(new Date(stored.rows[0].expires_at).getTime() > Date.now());
    assert.equal(stored.rows[0].consumed_at, null);

    assert.equal(await service.verify(rawToken), true);
    assert.equal(await service.verify(rawToken), false);
    const verified = await pool.query(
      "SELECT email_verified_at FROM users WHERE id = $1",
      [validUser.id],
    );
    assert.ok(verified.rows[0].email_verified_at);

    const verifyRaceUser = await addUser();
    const verifyRaceToken = await service.issue(verifyRaceUser.id, verifyRaceUser.email);
    assert.ok(verifyRaceToken);
    const concurrentVerifications = await Promise.all([
      service.verify(verifyRaceToken),
      service.verify(verifyRaceToken),
    ]);
    assert.equal(concurrentVerifications.filter(Boolean).length, 1);
    const verifyRaceState = await pool.query(
      "SELECT email_verified_at FROM users WHERE id = $1",
      [verifyRaceUser.id],
    );
    assert.ok(verifyRaceState.rows[0].email_verified_at);

    const concurrentUser = await addUser();
    const concurrentIssues = await Promise.all([
      service.issue(concurrentUser.id, concurrentUser.email),
      service.issue(concurrentUser.id, concurrentUser.email),
    ]);
    assert.equal(concurrentIssues.filter(Boolean).length, 1);
    const concurrentRows = await pool.query(
      "SELECT count(*)::int AS count FROM email_verification_tokens WHERE user_id = $1 AND consumed_at IS NULL",
      [concurrentUser.id],
    );
    assert.equal(concurrentRows.rows[0].count, 1);
    assert.equal(await service.issue(concurrentUser.id, concurrentUser.email), null);

    const expiredUser = await addUser();
    const expiredToken = await service.issue(expiredUser.id, expiredUser.email);
    assert.ok(expiredToken);
    await pool.query(
      "UPDATE email_verification_tokens SET created_at = now() - interval '1 hour', expires_at = now() - interval '1 minute' WHERE user_id = $1",
      [expiredUser.id],
    );
    assert.equal(await service.verify(expiredToken), false);
    const expiredAccount = await pool.query(
      "SELECT email_verified_at FROM users WHERE id = $1",
      [expiredUser.id],
    );
    assert.equal(expiredAccount.rows[0].email_verified_at, null);

    const disabledUser = await addUser();
    const disabledToken = await service.issue(disabledUser.id, disabledUser.email);
    assert.ok(disabledToken);
    await pool.query("UPDATE users SET status = 'disabled' WHERE id = $1", [disabledUser.id]);
    assert.equal(await service.verify(disabledToken), false);
    const disabledState = await pool.query(
      `SELECT users.email_verified_at, tokens.consumed_at
       FROM users
       JOIN email_verification_tokens AS tokens ON tokens.user_id = users.id
       WHERE users.id = $1`,
      [disabledUser.id],
    );
    assert.equal(disabledState.rows[0].email_verified_at, null);
    assert.ok(disabledState.rows[0].consumed_at);

    const ineligibleUser = await addUser("disabled");
    assert.equal(await service.issue(ineligibleUser.id, ineligibleUser.email), null);
    assert.equal(await service.issue(ineligibleUser.id, "other@example.test"), null);
  } finally {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  }
});
