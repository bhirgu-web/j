import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException,ForbiddenException } from "@nestjs/common";
import { JyotishiService } from "./jyotishi.service";

test("validates Jyotishi application input before database access",async()=>{
 const service=new JyotishiService({query:async()=>{throw new Error("database should not be reached");},getPool:()=>{throw new Error("database should not be reached");}} as never);
 await assert.rejects(service.submitApplication("u",{publicName:"A",legalName:"B",phoneE164:"123"}),BadRequestException);
 await assert.rejects(service.submitApplication("u",{publicName:"Name",legalName:"Legal",phoneE164:"+919876543210",experienceYears:81}),BadRequestException);
});

test("application requires a single-role active Jyotishi identity and audits owner-scoped submission",async()=>{
 const statements:{sql:string;params?:unknown[]}[]=[];
 const client={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT u.id FROM users"))return {rows:[{id:"jyotishi-user"}],rowCount:1};if(sql.includes("SELECT id,verification_status FROM jyotishi_profiles"))return {rows:[],rowCount:0};if(sql.includes("RETURNING id"))return {rows:[{id:"profile-1"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const db={getPool:()=>({connect:async()=>client}),query:async()=>({rows:[]})};
 const service=new JyotishiService(db as never);
 const result=await service.submitApplication("jyotishi-user",{publicName:"Jyotish Acharya",legalName:"Legal Name",phoneE164:"+919876543210",experienceYears:8,qualifications:["Acharya"],astrologySystems:["Vedic","KP"],languages:["hi","en"],address:{state:"Rajasthan",pinCode:"302001"}});
 assert.deepEqual(result,{success:true,profileId:"profile-1",verificationStatus:"applied"});
 const owner=statements.find(x=>x.sql.includes("SELECT u.id FROM users"));
 assert.deepEqual(owner?.params,["jyotishi-user"]);
 assert.ok(statements.some(x=>x.sql.includes("jyotishi.application_submitted")&&x.params?.[0]==="jyotishi-user"));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});

test("rejects an account without Jyotishi role before creating a profile",async()=>{
 const statements:string[]=[];
 const client={query:async(sql:string)=>{statements.push(sql);if(sql.includes("SELECT u.id FROM users"))return {rows:[],rowCount:0};return {rows:[],rowCount:0};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 await assert.rejects(service.submitApplication("wrong-role",{publicName:"Jyotish Acharya",legalName:"Legal Name",phoneE164:"+919876543210"}),ForbiddenException);
 assert.ok(!statements.some(x=>x.includes("INSERT INTO jyotishi_profiles")));
 assert.ok(statements.includes("ROLLBACK"));
});

test("Admin verification transitions are explicit, target-scoped and audited",async()=>{
 const statements:{sql:string;params?:unknown[]}[]=[];
 const client={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT id,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",verification_status:"under_review"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 const result=await service.transition("admin-actor","profile-1",{status:"verified"});
 assert.deepEqual(result,{success:true,profileId:"profile-1",verificationStatus:"verified"});
 assert.ok(statements.some(x=>x.sql.includes("admin.jyotishi_verification_changed")&&x.params?.[0]==="admin-actor"&&x.params?.[1]==="profile-1"));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});

test("cannot skip Jyotishi verification review or reject without a reason",async()=>{
 const statements:string[]=[];
 const client={query:async(sql:string)=>{statements.push(sql);if(sql.includes("SELECT id,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",verification_status:"applied"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 await assert.rejects(service.transition("admin","profile-1",{status:"active"}),BadRequestException);
 await assert.rejects(service.transition("admin","profile-1",{status:"rejected"}),BadRequestException);
 assert.ok(!statements.some(x=>x.includes("UPDATE jyotishi_profiles")));
});
