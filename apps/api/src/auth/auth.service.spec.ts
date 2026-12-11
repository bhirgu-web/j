import { strict as assert } from "node:assert";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { ConflictException, UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { hashPassword, hashSessionToken } from "./password";

test("login throttling serializes username attempts and commits each failure atomically", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  let failedAttempts = 0;
  let locked = false;
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      calls.push(sql.trim().replace(/\\s+/g, " "));
      if (sql.includes("SELECT locked_until FROM auth_login_attempts")) {
        return { rows: locked ? [{ locked_until: new Date(Date.now() + 60_000) }] : [], rowCount: locked ? 1 : 0 };
      }
      if (sql.includes("SELECT id FROM users WHERE lower(username)")) return { rows: [], rowCount: 0 };
      if (sql.includes("INSERT INTO auth_login_attempts")) {
        failedAttempts += 1;
        if (failedAttempts >= 8) locked = true;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => calls.push("RELEASE"),
  };
  const database = { getPool: () => ({ connect: async () => client }) };
  const auth = new AuthService(database as never);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await assert.rejects(
      auth.login("AdminUser", "wrong-password", attempt % 2 === 0 ? "admin" : "super_admin"),
      (error: unknown) => error instanceof UnauthorizedException && error.message.includes("incorrect"),
    );
  }
  assert.equal(failedAttempts, 8);
  assert.equal(calls.filter((sql) => sql.includes("pg_advisory_xact_lock")).length, 8);
  assert.equal(calls.filter((sql) => sql === "COMMIT").length, 8);
  await assert.rejects(
    auth.login("adminuser", "wrong-password", "admin"),
    (error: unknown) => error instanceof UnauthorizedException && error.message.includes("15 minutes"),
  );
  assert.equal(failedAttempts, 8, "locked attempts must not increment the failure counter");
  assert.equal(calls.filter((sql) => sql === "ROLLBACK").length, 0);
});

test("password change revokes every session and writes audit atomically", async () => {
  const calls: string[] = [];
  const passwordHash = await hashPassword("current-password-123");
  const client = {
    query: async (sql: string) => {
      calls.push(sql.trim().replace(/\\s+/g, " "));
      if (sql.includes("SELECT password_hash")) return { rows: [{ password_hash: passwordHash }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    },
    release: () => calls.push("RELEASE"),
  };
  const database = { getPool: () => ({ connect: async () => client }) };
  const auth = new AuthService(database as never);
  const result = await auth.changePassword("user-1", "current-password-123", "new-password-456");
  assert.equal(result.success, true);
  const revokeIndex = calls.findIndex((sql) => sql.startsWith("DELETE FROM auth_sessions"));
  const auditIndex = calls.findIndex((sql) => sql.startsWith("INSERT INTO audit_logs"));
  const commitIndex = calls.indexOf("COMMIT");
  assert.ok(revokeIndex > 0 && auditIndex > revokeIndex && commitIndex > auditIndex);
  assert.equal(calls.includes("ROLLBACK"), false);
});

test("incorrect current password rolls back without revoking sessions", async () => {
  const calls: string[] = [];
  const passwordHash = await hashPassword("correct-current-password");
  const client = {
    query: async (sql: string) => {
      calls.push(sql.trim().replace(/\\s+/g, " "));
      if (sql.includes("SELECT password_hash")) return { rows: [{ password_hash: passwordHash }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    },
    release: () => calls.push("RELEASE"),
  };
  const database = { getPool: () => ({ connect: async () => client }) };
  const auth = new AuthService(database as never);
  await assert.rejects(() => auth.changePassword("user-1", "wrong-current-password", "new-password-456"));
  assert.equal(calls.some((sql) => sql.startsWith("DELETE FROM auth_sessions")), false);
  assert.equal(calls.includes("ROLLBACK"), true);
  assert.equal(calls.includes("COMMIT"), false);
});


test("session authentication rejects malformed token segments before database access", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  let databaseCalls = 0;
  const database = { query: async () => { databaseCalls += 1; throw new Error("database must not be reached"); } };
  const auth = new AuthService(database as never);
  for (const token of ["", "a", "a.b.c", "a!.b", ".signature", "body."]) {
    await assert.rejects(() => auth.authenticate(token), UnauthorizedException);
  }
  assert.equal(databaseCalls, 0);
});

test("phone OTP session issuance locks active user and commits session atomically", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id,phone_e164")) return {rows:[{id:"user-1",phone_e164:"+919876543210",display_name:"Test",status:"active",phone_verified_at:new Date()}],rowCount:1};
      if(normalized.startsWith("SELECT r.code")) return {rows:[{code:"customer"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  const result=await auth.issueCustomerSession("user-1");
  assert.equal(result.user.id,"user-1");
  const lockIndex=calls.findIndex(sql=>sql.includes("FOR UPDATE"));
  const sessionIndex=calls.findIndex(sql=>sql.startsWith("INSERT INTO auth_sessions"));
  const commitIndex=calls.indexOf("COMMIT");
  assert.ok(lockIndex>0&&sessionIndex>lockIndex&&commitIndex>sessionIndex);
  assert.equal(calls.includes("ROLLBACK"),false);
});

test("phone OTP session issuance rejects suspended accounts without creating a session", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id,phone_e164")) return {rows:[{id:"user-1",phone_e164:"+919876543210",display_name:"Test",status:"suspended",phone_verified_at:new Date()}],rowCount:1};
      if(normalized.startsWith("SELECT r.code")) return {rows:[{code:"customer"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  await assert.rejects(()=>auth.issueCustomerSession("user-1"),UnauthorizedException);
  assert.equal(calls.some(sql=>sql.startsWith("INSERT INTO auth_sessions")),false);
  assert.equal(calls.includes("ROLLBACK"),true);
  assert.equal(calls.includes("COMMIT"),false);
});

test("account suspension locks the user and atomically revokes sessions with its audit event", async () => {
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id FROM users")) return {rows:[{id:"user-1"}],rowCount:1};
      if(normalized.startsWith("SELECT r.code")) return {rows:[{code:"jyotishi"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  const result=await auth.setJyotishiStatus("admin-1","user-1","suspended");
  assert.equal(result.success,true);
  const lockIndex=calls.findIndex(sql=>sql.includes("FOR UPDATE"));
  const statusIndex=calls.findIndex(sql=>sql.startsWith("UPDATE users SET status"));
  const revokeIndex=calls.findIndex(sql=>sql.startsWith("DELETE FROM auth_sessions"));
  const auditIndex=calls.findIndex(sql=>sql.startsWith("INSERT INTO audit_logs"));
  const commitIndex=calls.indexOf("COMMIT");
  assert.ok(lockIndex>0&&statusIndex>lockIndex&&revokeIndex>statusIndex&&auditIndex>revokeIndex&&commitIndex>auditIndex);
  assert.equal(calls.includes("ROLLBACK"),false);
});

test("Pandit OTP session issuance rejects a suspended Pandit profile", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id,phone_e164")) return {rows:[{id:"pandit-1",phone_e164:"+919876543210",display_name:"Pandit",status:"active",phone_verified_at:new Date()}],rowCount:1};
      if(normalized.startsWith("SELECT r.code")) return {rows:[{code:"pandit"}],rowCount:1};
      if(normalized.startsWith("SELECT verification_status FROM pandit_profiles")) return {rows:[{verification_status:"suspended"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  await assert.rejects(()=>auth.issuePanditSession("pandit-1"),UnauthorizedException);
  assert.equal(calls.some(sql=>sql.startsWith("INSERT INTO auth_sessions")),false);
  assert.equal(calls.includes("ROLLBACK"),true);
  assert.equal(calls.includes("COMMIT"),false);
});

function makeTestSessionToken(sub="user-1",aud="customer") {
  const secret="ci-only-auth-token-secret-32-characters-minimum";
  process.env.AUTH_TOKEN_SECRET=secret;
  const body=Buffer.from(JSON.stringify({sub,aud,exp:Date.now()+60_000})).toString("base64url");
  const signature=createHmac("sha256",secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

test("session authentication locks user before session and atomically updates last-used", async () => {
  const token=makeTestSessionToken();
  const calls:string[]=[];
  const client={
    query:async(sql:string,params?:unknown[])=>{
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id,username"))return {rows:[{id:"user-1",username:"customer",display_name:"Customer",phone_e164:"+919876543210",must_change_password:false}],rowCount:1};
      if(normalized.startsWith("SELECT id FROM auth_sessions")) {
        assert.deepEqual(params,["user-1",hashSessionToken(token)]);
        return {rows:[{id:"session-1"}],rowCount:1};
      }
      if(normalized.startsWith("SELECT r.code"))return {rows:[{code:"customer"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  const user=await auth.authenticate(token);
  assert.equal(user.id,"user-1");
  assert.deepEqual(user.roles,["customer"]);
  assert.equal(user.session_audience,"customer");
  const userLock=calls.findIndex(sql=>sql.includes("FOR SHARE"));
  const sessionLock=calls.findIndex(sql=>sql.includes("FROM auth_sessions")&&sql.includes("FOR UPDATE"));
  const touch=calls.findIndex(sql=>sql.startsWith("UPDATE auth_sessions SET last_used_at"));
  const commit=calls.indexOf("COMMIT");
  assert.ok(userLock>0&&sessionLock>userLock&&touch>sessionLock&&commit>touch);
});

test("session authentication rejects a concurrently revoked or expired session", async () => {
  const token=makeTestSessionToken();
  const calls:string[]=[];
  const client={
    query:async(sql:string)=>{
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id,username"))return {rows:[{id:"user-1",username:"customer",display_name:"Customer",phone_e164:null,must_change_password:false}],rowCount:1};
      if(normalized.startsWith("SELECT id FROM auth_sessions"))return {rows:[],rowCount:0};
      return {rows:[],rowCount:0};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  await assert.rejects(()=>auth.authenticate(token),UnauthorizedException);
  assert.equal(calls.includes("COMMIT"),false);
  assert.equal(calls.includes("ROLLBACK"),true);
  assert.equal(calls.some(sql=>sql.startsWith("UPDATE auth_sessions SET last_used_at")),false);
});



test("administrator suspension locks user separately from roles and revokes sessions atomically", async () => {
  const calls:string[]=[];
  const client={
    query:async(sql:string)=>{
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id FROM users WHERE id=$1 FOR UPDATE"))return {rows:[{id:"staff-1"}],rowCount:1};
      if(normalized.startsWith("SELECT r.code"))return {rows:[{code:"support"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  assert.deepEqual(await auth.setAdministratorStatus("admin-1","staff-1","suspended"),{success:true});
  const userLock=calls.findIndex(sql=>sql.includes("SELECT id FROM users")&&sql.includes("FOR UPDATE"));
  const roles=calls.findIndex(sql=>sql.startsWith("SELECT r.code"));
  const update=calls.findIndex(sql=>sql.startsWith("UPDATE users SET status"));
  const revoke=calls.findIndex(sql=>sql.startsWith("DELETE FROM auth_sessions"));
  const audit=calls.findIndex(sql=>sql.startsWith("INSERT INTO audit_logs"));
  const commit=calls.indexOf("COMMIT");
  assert.ok(userLock>0&&roles>userLock&&update>roles&&revoke>update&&audit>revoke&&commit>audit);
  assert.equal(calls.some(sql=>sql.includes("GROUP BY")&&sql.includes("FOR UPDATE")),false);
});

test("ordinary administrator status changes cannot suspend Super Admin accounts", async () => {
  const calls:string[]=[];
  const client={
    query:async(sql:string)=>{
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push(normalized);
      if(normalized.startsWith("SELECT id FROM users WHERE id=$1 FOR UPDATE"))return {rows:[{id:"root-1"}],rowCount:1};
      if(normalized.startsWith("SELECT r.code"))return {rows:[{code:"super_admin"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>calls.push("RELEASE"),
  };
  const auth=new AuthService({getPool:()=>({connect:async()=>client})} as never);
  await assert.rejects(()=>auth.setAdministratorStatus("admin-1","root-1","suspended"));
  assert.equal(calls.some(sql=>sql.startsWith("UPDATE users SET status")),false);
  assert.equal(calls.includes("ROLLBACK"),true);
  assert.equal(calls.includes("COMMIT"),false);
});

for (const accountType of ["administrator", "jyotishi"] as const) {
  test(`concurrent duplicate ${accountType} creation maps the database unique constraint to HTTP conflict`, async () => {
    const calls: string[] = [];
    const client = {
      query: async (sql: string) => {
        const normalized = sql.trim().replace(/\\s+/g, " ");
        calls.push(normalized);
        if (normalized.startsWith("INSERT INTO users")) {
          const error = Object.assign(new Error("duplicate key"), { code: "23505" });
          throw error;
        }
        return { rows: [], rowCount: 1 };
      },
      release: () => calls.push("RELEASE"),
    };
    const database = {
      query: async () => ({ rows: [], rowCount: 0 }),
      getPool: () => ({ connect: async () => client }),
    };
    const auth = new AuthService(database as never);
    const body = { username: "duplicate-user", displayName: "Duplicate User", password: "long-enough-password-123", role: "support" };
    const create = accountType === "administrator"
      ? auth.createAdministrator("actor-1", body)
      : auth.createJyotishi("actor-1", body);
    await assert.rejects(create, ConflictException);
    assert.equal(calls.includes("ROLLBACK"), true);
    assert.equal(calls.includes("COMMIT"), false);
    assert.equal(calls.includes("RELEASE"), true);
  });
}


test("Super Admin Jyotishi provisioning creates a single-role temporary-password account with audit", async () => {
  const calls:Array<{sql:string;params?:unknown[]}>= [];
  const client={
    query:async(sql:string,params?:unknown[])=>{
      const normalized=sql.trim().replace(/\\s+/g," ");
      calls.push({sql:normalized,params});
      if(normalized.startsWith("INSERT INTO users"))return {rows:[{id:"jyotishi-user-1"}],rowCount:1};
      if(normalized==="SELECT id FROM roles WHERE code='jyotishi'")return {rows:[{id:"jyotishi-role-id"}],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release:()=>undefined,
  };
  const database={
    query:async()=>({rows:[],rowCount:0}),
    getPool:()=>({connect:async()=>client}),
  };
  const auth=new AuthService(database as never);
  const result=await auth.createJyotishi("super-admin-1",{
    username:"jyotishi.test",displayName:"Jyotishi Test",password:"a-strong-temporary-password-123",
  });
  assert.deepEqual(result,{
    id:"jyotishi-user-1",username:"jyotishi.test",displayName:"Jyotishi Test",
    role:"jyotishi",status:"active",mustChangePassword:true,
  });
  const userInsert=calls.find(call=>call.sql.startsWith("INSERT INTO users"));
  assert.ok(userInsert);
  assert.equal(userInsert.params?.[1],"jyotishi.test@jyotishi.karma-phal-jyotish.invalid");
  const roleInsert=calls.find(call=>call.sql.startsWith("INSERT INTO user_roles"));
  assert.deepEqual(roleInsert?.params,["jyotishi-user-1","jyotishi-role-id"]);
  const audit=calls.find(call=>call.sql.startsWith("INSERT INTO audit_logs"));
  assert.ok(audit);
  assert.equal(audit.params?.[0],"super-admin-1");
  assert.equal(calls.at(-1)?.sql,"COMMIT");
});


test("provisioned staff account audit is read-only and excludes credential and contact data", async () => {
  const statements: string[] = [];
  const database = {
    query: async (sql: string) => {
      statements.push(sql);
      return {
        rows: [{
          id: "staff-1",
          username: "pandit01",
          display_name: "Pandit One",
          status: "active",
          must_change_password: true,
          created_at: new Date("2026-01-01T00:00:00Z"),
          roles: ["pandit"],
        }],
        rowCount: 1,
      };
    },
  };
  const auth = new AuthService(database as never);
  const result = await auth.listProvisionedStaffAccounts();
  assert.equal(result.accountCount, 1);
  assert.equal(result.accounts[0].username, "pandit01");
  assert.deepEqual(result.accounts[0].roles, ["pandit"]);
  assert.equal(result.accounts[0].must_change_password, true);
  assert.equal(statements.length, 1);
  assert.equal(statements[0].trimStart().startsWith("SELECT"), true);
  assert.match(statements[0], /'super_admin'.*'jyotishi'.*'pandit'/);
  assert.doesNotMatch(statements[0], /password_hash|email|phone_e164/i);
  assert.doesNotMatch(statements[0], /\b(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b/i);
});


test("valid password on the wrong portal returns the same generic failure and increments throttling", async () => {
  process.env.AUTH_TOKEN_SECRET = "ci-only-auth-token-secret-32-characters-minimum";
  const passwordHash = await hashPassword("valid-account-password-123");
  const calls: string[] = [];
  const client = {
    query: async (sql: string) => {
      const normalized = sql.trim().replace(/\\s+/g, " ");
      calls.push(normalized);
      if (normalized.includes("SELECT locked_until FROM auth_login_attempts")) return { rows: [], rowCount: 0 };
      if (normalized.startsWith("SELECT id FROM users WHERE lower(username)")) return { rows: [{ id: "staff-1" }], rowCount: 1 };
      if (normalized.includes("FROM users u LEFT JOIN user_roles")) {
        return { rows: [{ id: "staff-1", username: "staff", display_name: "Staff", password_hash: passwordHash, must_change_password: false, roles: ["admin"] }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release: () => calls.push("RELEASE"),
  };
  const auth = new AuthService({ getPool: () => ({ connect: async () => client }) } as never);
  await assert.rejects(
    auth.login("staff", "valid-account-password-123", "customer"),
    (error: unknown) => error instanceof UnauthorizedException && error.message === "Username or password is incorrect.",
  );
  assert.equal(calls.some((sql) => sql.startsWith("INSERT INTO auth_login_attempts")), true);
  assert.equal(calls.some((sql) => sql.includes("outcome) VALUES") && sql.includes("'failure'")), true);
  assert.equal(calls.some((sql) => sql.startsWith("INSERT INTO auth_sessions")), false);
  assert.equal(calls.includes("COMMIT"), true);
  assert.equal(calls.includes("ROLLBACK"), false);
});
