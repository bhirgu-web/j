import "reflect-metadata";
import { Pool } from "pg";
import { hashPassword } from "../src/auth/password";

async function bootstrapAdmin() {
  const { DATABASE_URL, ADMIN_BOOTSTRAP_USERNAME, ADMIN_BOOTSTRAP_PASSWORD } = process.env;
  if (!DATABASE_URL) throw new Error("DATABASE_URL is required.");
  if (!ADMIN_BOOTSTRAP_USERNAME || !ADMIN_BOOTSTRAP_PASSWORD) {
    throw new Error("Set ADMIN_BOOTSTRAP_USERNAME and ADMIN_BOOTSTRAP_PASSWORD in the private environment.");
  }
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(ADMIN_BOOTSTRAP_USERNAME)) {
    throw new Error("Bootstrap username must be 3-40 characters and contain only letters, numbers, dots, underscores or hyphens.");
  }
  if (ADMIN_BOOTSTRAP_PASSWORD.length < 12 || ADMIN_BOOTSTRAP_PASSWORD.length > 256) {
    throw new Error("Bootstrap password must be between 12 and 256 characters. It is temporary and must be changed immediately after first login.");
  }

  const pool = new Pool({ connectionString: DATABASE_URL, max: 1 });
  try {
    const existing = await pool.query("SELECT id FROM users WHERE lower(username) = lower($1)", [ADMIN_BOOTSTRAP_USERNAME]);
    if (existing.rowCount) throw new Error("Bootstrap username already exists; refusing to reset or overwrite it.");
    const passwordHash = await hashPassword(ADMIN_BOOTSTRAP_PASSWORD);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const user = await client.query(
        `INSERT INTO users (username, email, display_name, password_hash, status, must_change_password)
         VALUES ($1, $2, $3, $4, 'active', true) RETURNING id`,
        [ADMIN_BOOTSTRAP_USERNAME, `${ADMIN_BOOTSTRAP_USERNAME.toLowerCase()}@admin.karma-phal-jyotish.invalid`, "Super Administrator", passwordHash],
      );
      const role = await client.query("SELECT id FROM roles WHERE code = 'super_admin'");
      if (!role.rowCount) throw new Error("super_admin role is missing; run database migrations first.");
      await client.query("INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)", [user.rows[0].id, role.rows[0].id]);
      await client.query(
        "INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES ($1, 'admin.bootstrap_created', 'user', $2)",
        [user.rows[0].id, user.rows[0].id],
      );
      await client.query("COMMIT");
      console.log(`Bootstrap Super Admin '${ADMIN_BOOTSTRAP_USERNAME}' created. Change the temporary password immediately after first login.`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

bootstrapAdmin().catch((error: unknown) => {
  console.error("Admin bootstrap failed:", error);
  process.exitCode = 1;
});
