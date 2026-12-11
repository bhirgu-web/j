import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException,UnauthorizedException } from "@nestjs/common";
import { ProfessionalPortalAuthGuard } from "./professional-portal-auth.guard";

function makeGuard(user:Record<string,unknown>|null,header:unknown="Bearer token") {
  const auth={authenticate:async()=>{if(!user)throw new UnauthorizedException();return user;}};
  const request:{headers:{authorization?:unknown};adminUser?:unknown;panditUser?:unknown;jyotishiUser?:unknown}={headers:{authorization:header}};
  const context={switchToHttp:()=>({getRequest:()=>request})};
  return {run:()=>new ProfessionalPortalAuthGuard(auth as never).canActivate(context as never),request};
}

test("Pandit session is attached only as panditUser",async()=>{
  const {run,request}=makeGuard({id:"p1",session_audience:"pandit",roles:["pandit"],must_change_password:false});
  assert.equal(await run(),true);assert.equal((request.panditUser as {id:string}).id,"p1");assert.equal(request.adminUser,undefined);
});
test("Admin session is attached as adminUser for permission-checked professional operations",async()=>{
  const {run,request}=makeGuard({id:"a1",session_audience:"admin",roles:["admin"],must_change_password:false});
  assert.equal(await run(),true);assert.equal((request.adminUser as {id:string}).id,"a1");assert.equal(request.panditUser,undefined);
});
test("Super Admin session is attached as adminUser without professional impersonation",async()=>{
  const {run,request}=makeGuard({id:"s1",session_audience:"super_admin",roles:["super_admin"],must_change_password:false});
  assert.equal(await run(),true);assert.equal((request.adminUser as {id:string}).id,"s1");assert.equal(request.panditUser,undefined);
});
test("Customer and malformed portal-role combinations are rejected",async()=>{
  for(const user of [
    {id:"c1",session_audience:"customer",roles:["customer"],must_change_password:false},
    {id:"p2",session_audience:"pandit",roles:["pandit","admin"],must_change_password:false},
    {id:"s2",session_audience:"super_admin",roles:["super_admin","admin"],must_change_password:false},
    {id:"a2",session_audience:"admin",roles:["support","super_admin"],must_change_password:false}
  ]) await assert.rejects(makeGuard(user).run(),ForbiddenException);
});
test("temporary-password sessions cannot access professional operational routes",async()=>{
  await assert.rejects(makeGuard({id:"s1",session_audience:"super_admin",roles:["super_admin"],must_change_password:true}).run(),ForbiddenException);
});
test("missing bearer token is rejected before authentication",async()=>{
  await assert.rejects(makeGuard(null,undefined).run(),UnauthorizedException);
});

test("Jyotishi session is attached only as jyotishiUser",async()=>{
  const {run,request}=makeGuard({id:"j1",session_audience:"jyotishi",roles:["jyotishi"],must_change_password:false});
  assert.equal(await run(),true);
  assert.equal((request.jyotishiUser as {id:string}).id,"j1");
  assert.equal(request.adminUser,undefined);
  assert.equal(request.panditUser,undefined);
});
test("Jyotishi role mismatch and temporary password are rejected",async()=>{
  await assert.rejects(makeGuard({id:"j1",session_audience:"jyotishi",roles:["jyotishi","pandit"],must_change_password:false}).run(),ForbiddenException);
  await assert.rejects(makeGuard({id:"j1",session_audience:"jyotishi",roles:["jyotishi"],must_change_password:true}).run(),ForbiddenException);
});
