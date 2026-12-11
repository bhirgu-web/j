import {
  Injectable, UnauthorizedException, ForbiddenException, BadRequestException, ConflictException, ServiceUnavailableException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { hashPassword, hashSessionToken, verifyPassword } from "./password";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
type AuthUser = { id:string; username:string; display_name:string; password_hash:string; must_change_password:boolean; roles:string[] };
export type PortalAudience = "admin" | "super_admin" | "pandit" | "jyotishi" | "customer";
const PORTAL_ROLES: Record<PortalAudience,string[]> = {
  admin:["admin","support","finance","reviewer"],
  super_admin:["super_admin"],
  pandit:["pandit"],
  jyotishi:["jyotishi"],
  customer:["customer"],
};
@Injectable()
export class AuthService {
  constructor(private readonly database:DatabaseService) {}
  private get secret():string {
    const secret=process.env.AUTH_TOKEN_SECRET;
    if(!secret||secret.length<32)throw new Error("AUTH_TOKEN_SECRET must be configured with at least 32 characters.");
    return secret;
  }
  private sign(payload:Record<string,unknown>):string {
    const body=Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature=createHmac("sha256",this.secret).update(body).digest("base64url");
    return `${body}.${signature}`;
  }
  private verify(token:string):{sub:string;exp:number;aud:PortalAudience} {
    const [body,signature]=token.split(".");
    if(!body||!signature)throw new UnauthorizedException("Invalid session.");
    const expected=createHmac("sha256",this.secret).update(body).digest();
    const actual=Buffer.from(signature,"base64url");
    if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw new UnauthorizedException("Invalid session.");
    try {
      const payload=JSON.parse(Buffer.from(body,"base64url").toString("utf8"));
      if(typeof payload.sub!=="string"||typeof payload.exp!=="number"||payload.exp<Date.now()||!["admin","super_admin","pandit","jyotishi","customer"].includes(payload.aud))throw new UnauthorizedException("Session expired.");
      return payload;
    } catch { throw new UnauthorizedException("Invalid session."); }
  }
  async login(usernameInput:unknown,passwordInput:unknown,audience:PortalAudience="admin") {
    if(typeof usernameInput!=="string"||typeof passwordInput!=="string")throw new BadRequestException("Username and password are required.");
    const username=usernameInput.trim();
    if(!username||username.length>40||passwordInput.length>256)throw new BadRequestException("Invalid credentials.");
    const loginKey=createHmac("sha256",this.secret).update(`login-attempt:${username.toLowerCase()}`).digest("hex");
    const lock=await this.database.query<{locked_until:Date|null}>(
      "SELECT locked_until FROM auth_login_attempts WHERE identifier_hash=$1 AND locked_until>now()",[loginKey]);
    if(lock.rows[0])throw new UnauthorizedException("Too many login attempts. Please try again after 15 minutes.");
    const result=await this.database.query<AuthUser>(
      `SELECT u.id,u.username,u.display_name,u.password_hash,u.must_change_password,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id
       WHERE lower(u.username)=lower($1) AND u.status='active' GROUP BY u.id`,[username]);
    const user=result.rows[0];
    if(!user?.password_hash||!(await verifyPassword(passwordInput,user.password_hash))) {
      await this.database.query(
        `INSERT INTO auth_login_attempts (identifier_hash,failed_attempts,window_started_at,locked_until,updated_at)
         VALUES ($1,1,now(),NULL,now())
         ON CONFLICT (identifier_hash) DO UPDATE SET
           failed_attempts=CASE WHEN auth_login_attempts.window_started_at<=now()-interval '15 minutes' THEN 1 ELSE auth_login_attempts.failed_attempts+1 END,
           window_started_at=CASE WHEN auth_login_attempts.window_started_at<=now()-interval '15 minutes' THEN now() ELSE auth_login_attempts.window_started_at END,
           locked_until=CASE WHEN (CASE WHEN auth_login_attempts.window_started_at<=now()-interval '15 minutes' THEN 1 ELSE auth_login_attempts.failed_attempts+1 END)>=8 THEN now()+interval '15 minutes' ELSE NULL END,
           updated_at=now()`,
        [loginKey]);
      await this.database.query(
        "INSERT INTO auth_login_events (identifier_hash,audience,outcome) VALUES ($1,$2,'failure')",
        [loginKey,audience]);
      throw new UnauthorizedException("Username or password is incorrect.");
    }
    const authorized=audience==="super_admin"||audience==="pandit"||audience==="jyotishi"
      ? user.roles.length===1&&user.roles[0]===audience
      : user.roles.some(role=>PORTAL_ROLES[audience].includes(role));
    if(!authorized)throw new ForbiddenException("This account is not authorized for this portal.");
    const expiresAt=new Date(Date.now()+SESSION_TTL_MS);
    const accessToken=this.sign({sub:user.id,exp:expiresAt.getTime(),aud:audience});
    await this.database.query("INSERT INTO auth_sessions (user_id,token_hash,expires_at) VALUES ($1,$2,$3)",[user.id,hashSessionToken(accessToken),expiresAt]);
    await this.database.query("DELETE FROM auth_login_attempts WHERE identifier_hash=$1",[loginKey]);
    await this.database.query(
      "INSERT INTO auth_login_events (identifier_hash,audience,outcome) VALUES ($1,$2,'success')",
      [loginKey,audience]);
    return {accessToken,expiresAt:expiresAt.toISOString(),mustChangePassword:user.must_change_password,user:{id:user.id,username:user.username,displayName:user.display_name,roles:user.roles}};
  }
  async authenticate(token:string) {
    const payload=this.verify(token);
    const session=await this.database.query<{id:string;username:string;display_name:string;phone_e164:string|null;roles:string[];must_change_password:boolean}>(
      `SELECT u.id,u.username,u.display_name,u.phone_e164,u.must_change_password,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM auth_sessions s JOIN users u ON u.id=s.user_id
       LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id
       WHERE s.user_id=$1 AND s.token_hash=$2 AND s.expires_at>now() AND u.status='active'
       GROUP BY u.id`,[payload.sub,hashSessionToken(token)]);
    const user=session.rows[0];
    if(!user)throw new UnauthorizedException("Session is invalid or expired.");
    await this.database.query("UPDATE auth_sessions SET last_used_at=now() WHERE token_hash=$1",[hashSessionToken(token)]);
    return {...user,session_audience:payload.aud};
  }
  async issueCustomerSession(userId:string) {
    const result=await this.database.query<{id:string;phone_e164:string;display_name:string;roles:string[]}>(
      `SELECT u.id,u.phone_e164,u.display_name,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
       WHERE u.id=$1 AND u.status='active' AND u.phone_verified_at IS NOT NULL
       GROUP BY u.id`,[userId]);
    const user=result.rows[0];
    if(!user||!user.roles.includes("customer"))throw new UnauthorizedException("Customer account is not active.");
    const expiresAt=new Date(Date.now()+SESSION_TTL_MS);
    const accessToken=this.sign({sub:user.id,exp:expiresAt.getTime(),aud:"customer"});
    await this.database.query("INSERT INTO auth_sessions (user_id,token_hash,expires_at) VALUES ($1,$2,$3)",[user.id,hashSessionToken(accessToken),expiresAt]);
    await this.database.query("UPDATE users SET last_login_at=now() WHERE id=$1",[user.id]);
    return {accessToken,expiresAt:expiresAt.toISOString(),user:{id:user.id,phoneNumber:user.phone_e164,displayName:user.display_name}};
  }
  async issuePanditSession(userId:string) {
    const result=await this.database.query<{id:string;phone_e164:string;display_name:string;roles:string[]}>(
      `SELECT u.id,u.phone_e164,u.display_name,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
       WHERE u.id=$1 AND u.status='active' AND u.phone_verified_at IS NOT NULL
       GROUP BY u.id`,[userId]);
    const user=result.rows[0];
    if(!user||user.roles.length!==1||user.roles[0]!=="pandit")throw new UnauthorizedException("Pandit account is not active or has an incompatible role.");
    const expiresAt=new Date(Date.now()+SESSION_TTL_MS);
    const accessToken=this.sign({sub:user.id,exp:expiresAt.getTime(),aud:"pandit"});
    await this.database.query("INSERT INTO auth_sessions (user_id,token_hash,expires_at) VALUES ($1,$2,$3)",[user.id,hashSessionToken(accessToken),expiresAt]);
    await this.database.query("UPDATE users SET last_login_at=now() WHERE id=$1",[user.id]);
    return {accessToken,expiresAt:expiresAt.toISOString(),user:{id:user.id,phoneNumber:user.phone_e164,displayName:user.display_name}};
  }
  async logout(token:string) {
    await this.database.query("DELETE FROM auth_sessions WHERE token_hash=$1",[hashSessionToken(token)]);
    return {success:true};
  }
  async changePassword(userId:string,currentPassword:unknown,newPassword:unknown) {
    if(typeof currentPassword!=="string"||typeof newPassword!=="string"||newPassword.length<12||newPassword.length>256)throw new BadRequestException("New password must contain at least 12 characters.");
    const result=await this.database.query<{password_hash:string}>("SELECT password_hash FROM users WHERE id=$1 AND status='active'",[userId]);
    const row=result.rows[0];
    if(!row?.password_hash||!(await verifyPassword(currentPassword,row.password_hash)))throw new UnauthorizedException("Current password is incorrect.");
    const passwordHash=await hashPassword(newPassword);
    await this.database.query("UPDATE users SET password_hash=$1,must_change_password=false,updated_at=now() WHERE id=$2",[passwordHash,userId]);
    await this.database.query("DELETE FROM auth_sessions WHERE user_id=$1",[userId]);
    await this.database.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id) VALUES ($1,'auth.password_changed','user',$2)",[userId,userId]);
    return {success:true,message:"Password changed. Please sign in again."};
  }
  async listProvisionedStaffAccounts() {
    const result = await this.database.query<{
      id: string;
      username: string;
      display_name: string;
      status: string;
      must_change_password: boolean;
      created_at: Date;
      roles: string[];
    }>(
      `SELECT u.id, u.username, u.display_name, u.status, u.must_change_password, u.created_at,
              COALESCE(array_agg(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id
        WHERE EXISTS (
          SELECT 1
            FROM user_roles staff_ur
            JOIN roles staff_r ON staff_r.id = staff_ur.role_id
           WHERE staff_ur.user_id = u.id
             AND staff_r.code IN ('admin', 'support', 'finance', 'reviewer', 'super_admin', 'jyotishi', 'pandit')
        )
        GROUP BY u.id
        ORDER BY u.created_at DESC, u.username ASC`,
    );
    return {
      auditedAt: new Date().toISOString(),
      accountCount: result.rows.length,
      accounts: result.rows,
    };
  }

  async listAdministrators() {
    const result=await this.database.query(
      `SELECT u.id,u.username,u.display_name,u.status,u.created_at,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
       WHERE r.code IN ('admin','support','finance','reviewer','super_admin')
       GROUP BY u.id ORDER BY u.created_at DESC`);
    return result.rows;
  }
  async createAdministrator(actorId:string,body:{username?:unknown;displayName?:unknown;password?:unknown;role?:unknown}) {
    const username=typeof body.username==="string"?body.username.trim():"";
    const displayName=typeof body.displayName==="string"?body.displayName.trim():"";
    const password=typeof body.password==="string"?body.password:"";
    const role=typeof body.role==="string"?body.role:"";
    if(!/^[A-Za-z0-9._-]{3,40}$/.test(username)||displayName.length<2||displayName.length>100||password.length<12||password.length>256)throw new BadRequestException("Enter a valid username, display name and password (minimum 12 characters).");
    if(!["admin","support","finance","reviewer"].includes(role))throw new BadRequestException("Unsupported administrator role.");
    const exists=await this.database.query("SELECT id FROM users WHERE lower(username)=lower($1)",[username]);
    if(exists.rowCount)throw new ConflictException("Username already exists.");
    const client=await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const email=`${username.toLowerCase()}@admin.karma-phal-jyotish.invalid`;
      const user=await client.query("INSERT INTO users (username,email,display_name,password_hash,status,must_change_password) VALUES ($1,$2,$3,$4,'active',true) RETURNING id",[username,email,displayName,await hashPassword(password)]);
      const roleRow=await client.query("SELECT id FROM roles WHERE code=$1",[role]);
      if(!roleRow.rowCount)throw new BadRequestException("Role is not configured.");
      await client.query("INSERT INTO user_roles (user_id,role_id) VALUES ($1,$2)",[user.rows[0].id,roleRow.rows[0].id]);
      await client.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'admin.user_created','user',$2,$3)",[actorId,user.rows[0].id,JSON.stringify({username,role})]);
      await client.query("COMMIT");
      return {id:user.rows[0].id,username,displayName,role,status:"active",mustChangePassword:true};
    } catch(error) { await client.query("ROLLBACK");throw error; }
    finally { client.release(); }
  }
  async listJyotishis() {
    const result=await this.database.query(
      `SELECT u.id,u.username,u.display_name,u.status,u.must_change_password,u.created_at,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
       WHERE r.code='jyotishi'
       GROUP BY u.id ORDER BY u.created_at DESC`);
    return result.rows;
  }
  async createJyotishi(actorId:string,body:{username?:unknown;displayName?:unknown;password?:unknown}) {
    const username=typeof body.username==="string"?body.username.trim():"";
    const displayName=typeof body.displayName==="string"?body.displayName.trim():"";
    const password=typeof body.password==="string"?body.password:"";
    if(!/^[A-Za-z0-9._-]{3,40}$/.test(username)||displayName.length<2||displayName.length>100||password.length<12||password.length>256)
      throw new BadRequestException("Enter a valid username, display name and password (minimum 12 characters).");
    const exists=await this.database.query("SELECT id FROM users WHERE lower(username)=lower($1)",[username]);
    if(exists.rowCount)throw new ConflictException("Username already exists.");
    const client=await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const email=`${username.toLowerCase()}@jyotishi.karma-phal-jyotish.invalid`;
      const user=await client.query("INSERT INTO users (username,email,display_name,password_hash,status,must_change_password) VALUES ($1,$2,$3,$4,'active',true) RETURNING id",
        [username,email,displayName,await hashPassword(password)]);
      const role=await client.query("SELECT id FROM roles WHERE code='jyotishi'");
      if(!role.rows[0])throw new ServiceUnavailableException("Jyotishi role is not configured.");
      await client.query("INSERT INTO user_roles (user_id,role_id) VALUES ($1,$2)",[user.rows[0].id,role.rows[0].id]);
      await client.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'jyotishi.account_created','user',$2,$3)",
        [actorId,user.rows[0].id,JSON.stringify({username,role:"jyotishi"})]);
      await client.query("COMMIT");
      return {id:user.rows[0].id,username,displayName,role:"jyotishi",status:"active",mustChangePassword:true};
    } catch(error) { await client.query("ROLLBACK");throw error; }
    finally { client.release(); }
  }
  async setJyotishiStatus(actorId:string,targetId:string,statusInput:unknown) {
    if(!["active","suspended"].includes(String(statusInput)))throw new BadRequestException("Status must be active or suspended.");
    if(actorId===targetId)throw new BadRequestException("You cannot suspend your own account.");
    const target=await this.database.query<{id:string;roles:string[]}>(
      `SELECT u.id,COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
       WHERE u.id=$1 GROUP BY u.id`,[targetId]);
    const row=target.rows[0];
    if(!row||row.roles.length!==1||row.roles[0]!=="jyotishi")throw new BadRequestException("Jyotishi account not found.");
    await this.database.query("UPDATE users SET status=$1,updated_at=now() WHERE id=$2",[statusInput,targetId]);
    if(statusInput==="suspended")await this.database.query("DELETE FROM auth_sessions WHERE user_id=$1",[targetId]);
    await this.database.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'jyotishi.account_status_changed','user',$2,$3)",
      [actorId,targetId,JSON.stringify({status:statusInput})]);
    return {success:true};
  }
  async setAdministratorStatus(actorId:string,targetId:string,statusInput:unknown) {
    if(!["active","suspended"].includes(String(statusInput)))throw new BadRequestException("Status must be active or suspended.");
    if(actorId===targetId)throw new BadRequestException("You cannot suspend your own account.");
    const target=await this.database.query<{id:string;roles:string[]}>(
      `SELECT u.id,COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL),'{}') AS roles
       FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
       WHERE u.id=$1 GROUP BY u.id`,[targetId]);
    const row=target.rows[0];
    if(!row||!row.roles.some(r=>["admin","support","finance","reviewer","super_admin"].includes(r)))throw new BadRequestException("Administrator account not found.");
    if(row.roles.includes("super_admin"))throw new ForbiddenException("Super Admin accounts require a separate protected recovery procedure.");
    await this.database.query("UPDATE users SET status=$1,updated_at=now() WHERE id=$2",[statusInput,targetId]);
    if(statusInput==="suspended")await this.database.query("DELETE FROM auth_sessions WHERE user_id=$1",[targetId]);
    await this.database.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'admin.user_status_changed','user',$2,$3)",[actorId,targetId,JSON.stringify({status:statusInput})]);
    return {success:true};
  }
}
