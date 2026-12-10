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

test("availability validation rejects overlapping slots and invalid IANA timezones before database access",async()=>{
 const service=new JyotishiService({query:async()=>{throw new Error("database should not be reached");},getPool:()=>{throw new Error("database should not be reached");}} as never);
 await assert.rejects(service.replaceMyAvailability("jyotishi-user",[
  {weekday:1,startTime:"09:00",endTime:"12:00"},
  {weekday:1,startTime:"11:00",endTime:"13:00"}
 ]),BadRequestException);
 await assert.rejects(service.replaceMyAvailability("jyotishi-user",[
  {weekday:1,startTime:"09:00",endTime:"12:00",timezone:"Mars/Olympus"}
 ]),BadRequestException);
});

test("active Jyotishi can replace only their own availability and the mutation is audited",async()=>{
 const statements:{sql:string;params?:unknown[]}[]=[];
 const client={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT id,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",verification_status:"active"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 const result=await service.replaceMyAvailability("jyotishi-user",[
  {weekday:1,startTime:"09:00",endTime:"12:00"},
  {weekday:3,startTime:"14:00",endTime:"16:00",timezone:"Asia/Kolkata"}
 ]);
 assert.deepEqual(result,{success:true,slotCount:2});
 assert.ok(statements.some(x=>x.sql.includes("DELETE FROM jyotishi_availability_rules WHERE jyotishi_profile_id=$1")&&x.params?.[0]==="profile-1"));
 assert.equal(statements.filter(x=>x.sql.includes("INSERT INTO jyotishi_availability_rules")).length,2);
 assert.ok(statements.some(x=>x.sql.includes("jyotishi.availability_updated")&&x.params?.[0]==="jyotishi-user"&&x.params?.[1]==="profile-1"));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});

test("non-active Jyotishi cannot publish availability",async()=>{
 const statements:string[]=[];
 const client={query:async(sql:string)=>{statements.push(sql);if(sql.includes("SELECT id,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",verification_status:"verified"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 await assert.rejects(service.replaceMyAvailability("jyotishi-user",[]),ForbiddenException);
 assert.ok(!statements.some(x=>x.includes("DELETE FROM jyotishi_availability_rules")));
 assert.ok(statements.includes("ROLLBACK"));
});

test("Admin availability lookup validates the target and records the acting Admin",async()=>{
 const statements:{sql:string;params?:unknown[]}[]=[];
 const db={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT id FROM jyotishi_profiles"))return {rows:[{id:"profile-0000"}],rowCount:1};if(sql.includes("SELECT id,weekday"))return {rows:[{weekday:2,start_time:"09:00",end_time:"10:00"}],rowCount:1};return {rows:[],rowCount:1};}};
 const service=new JyotishiService(db as never);
 await assert.rejects(service.getAdminAvailability("admin","not-a-uuid"),BadRequestException);
 const result=await service.getAdminAvailability("admin","123e4567-e89b-42d3-a456-426614174000");
 assert.equal(result.items.length,1);
 assert.ok(statements.some(x=>x.sql.includes("admin.jyotishi_availability_viewed")&&x.params?.[0]==="admin"&&x.params?.[1]==="123e4567-e89b-42d3-a456-426614174000"));
});

test("Admin suspension disables all previously published Jyotishi availability",async()=>{
 const statements:string[]=[];
 const client={query:async(sql:string)=>{statements.push(sql);if(sql.includes("SELECT id,user_id,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",user_id:"jyotishi-user",verification_status:"active"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 const result=await service.transition("admin-actor","profile-1",{status:"suspended",reason:"Verification concern"});
 assert.equal(result.verificationStatus,"suspended");
 assert.ok(statements.some(x=>x.includes("UPDATE jyotishi_availability_rules SET is_active=false")));
 assert.ok(statements.includes("COMMIT"));
});

test("Jyotishi service selection validates UUIDs and duplicate IDs before database access",async()=>{
 const service=new JyotishiService({getPool:()=>{throw new Error("database should not be reached");}} as never);
 await assert.rejects(service.replaceMyServices("jyotishi-user",["bad-id"]),BadRequestException);
 await assert.rejects(service.replaceMyServices("jyotishi-user",["11111111-1111-4111-8111-111111111111","11111111-1111-4111-8111-111111111111"]),BadRequestException);
 await assert.rejects(service.replaceMyServices("jyotishi-user",Array(31).fill("11111111-1111-4111-8111-111111111111")),BadRequestException);
});

test("active Jyotishi can select only published online services; selections are audited and not bookable",async()=>{
 const statements:{sql:string;params?:unknown[]}[]=[];
 const client={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT id,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",verification_status:"active"}],rowCount:1};if(sql.includes("SELECT id FROM services"))return {rows:[{id:"11111111-1111-4111-8111-111111111111"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 const result=await service.replaceMyServices("jyotishi-user",["11111111-1111-4111-8111-111111111111"]);
 assert.deepEqual(result,{success:true,selectedCount:1,bookable:false,message:"Service preferences saved. Customer booking remains disabled until provider-aware booking and finance workflows are ready."});
 assert.ok(statements.some(x=>x.sql.includes("delivery_mode IN ('online','both')")&&JSON.stringify(x.params?.[0])===JSON.stringify(["11111111-1111-4111-8111-111111111111"])));
 assert.ok(statements.some(x=>x.sql.includes("jyotishi.services_updated")&&x.params?.[0]==="jyotishi-user"));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});

test("unapproved Jyotishi cannot publish service offerings",async()=>{
 const statements:string[]=[];
 const client={query:async(sql:string)=>{statements.push(sql);if(sql.includes("SELECT id,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",verification_status:"verified"}],rowCount:1};return {rows:[],rowCount:1};},release:()=>undefined};
 const service=new JyotishiService({getPool:()=>({connect:async()=>client})} as never);
 await assert.rejects(service.replaceMyServices("jyotishi-user",[]),ForbiddenException);
 assert.ok(!statements.some(x=>x.includes("UPDATE jyotishi_services")));
 assert.ok(statements.includes("ROLLBACK"));
});

test("Admin service offering review is target-scoped and audited",async()=>{
 const statements:{sql:string;params?:unknown[]}[]=[];
 const db={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT id,public_name,verification_status FROM jyotishi_profiles"))return {rows:[{id:"profile-1",public_name:"Acharya",verification_status:"active"}],rowCount:1};if(sql.includes("FROM services s LEFT JOIN jyotishi_services"))return {rows:[{id:"service-1",is_selected:true}],rowCount:1};return {rows:[],rowCount:1};}};
 const service=new JyotishiService(db as never);
 await assert.rejects(service.getAdminServices("admin","not-a-uuid"),BadRequestException);
 const result=await service.getAdminServices("admin","123e4567-e89b-42d3-a456-426614174000");
 assert.equal(result.bookable,false);
 assert.equal(result.items.length,1);
 assert.ok(statements.some(x=>x.sql.includes("admin.jyotishi_services_viewed")&&x.params?.[0]==="admin"&&x.params?.[1]==="123e4567-e89b-42d3-a456-426614174000"));
});
