import { strict as assert } from "node:assert";
import { test } from "node:test";
import { ForbiddenException,ConflictException,BadRequestException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { ConsultationChatService } from "./consultation-chat.service";

function makeDb(rows:unknown[]=[]){
 const calls:{sql:string;values:unknown[]}[]=[];
 const db={query:async(sql:string,values:unknown[]=[])=>{calls.push({sql,values});const selected=sql.includes("FROM consultation_coin_sessions s")?rows.slice(0,1):rows.slice(1);return {rows:selected,rowCount:selected.length};}};
 return {db:db as unknown as DatabaseService,calls};
}
const session={session_id:"session-1",booking_id:"booking-1",customer_id:"customer-1",provider_type:"pandit" as const,pandit_profile_id:"pandit-profile-1",pandit_user_id:"pandit-1",pandit_status:"active",jyotishi_profile_id:null,jyotishi_user_id:null,jyotishi_status:null,session_status:"active",booking_status:"in_progress"};
test("chat history is limited to the authenticated customer and active session",async()=>{
 const f=makeDb([session,{id:"m1",sender_role:"pandit",message_text:"नमस्ते",created_at:new Date()}]);
 const chat=new ConsultationChatService(f.db);
 const rows=await chat.list({kind:"customer",userId:"customer-1"},"123e4567-e89b-42d3-a456-426614174000");
 assert.equal(rows.length,1);
 assert.deepEqual(f.calls[0].values,["123e4567-e89b-42d3-a456-426614174000"]);
 assert.match(f.calls[0].sql,/JOIN pandit_profiles/);
});
test("chat access is denied to a different customer",async()=>{
 const f=makeDb([session]);
 const chat=new ConsultationChatService(f.db);
 await assert.rejects(()=>chat.list({kind:"customer",userId:"other-customer"},"123e4567-e89b-42d3-a456-426614174000"),ForbiddenException);
});
test("chat access is denied to a Pandit not assigned to the booking",async()=>{
 const f=makeDb([session]);
 const chat=new ConsultationChatService(f.db);
 await assert.rejects(()=>chat.list({kind:"pandit",userId:"other-pandit"},"123e4567-e89b-42d3-a456-426614174000"),ForbiddenException);
});
test("ended consultations cannot be used for chat",async()=>{
 const f=makeDb([{...session,session_status:"ended",booking_status:"completed"}]);
 const chat=new ConsultationChatService(f.db);
 await assert.rejects(()=>chat.list({kind:"customer",userId:"customer-1"},"123e4567-e89b-42d3-a456-426614174000"),ConflictException);
});
test("Jyotishi-owned booking cannot enter the Pandit-only chat transport",async()=>{
 const jyotishi={...session,provider_type:"jyotishi" as const,pandit_profile_id:null,pandit_user_id:null,pandit_status:null,jyotishi_profile_id:"jyotishi-profile-1",jyotishi_user_id:"jyotishi-1",jyotishi_status:"active"};
 const f=makeDb([jyotishi]);
 const chat=new ConsultationChatService(f.db);
 await assert.rejects(()=>chat.list({kind:"customer",userId:"customer-1"},"123e4567-e89b-42d3-a456-426614174000"),ConflictException);
});
test("inactive Pandit cannot read an otherwise active consultation chat",async()=>{
 const f=makeDb([{...session,pandit_status:"suspended"}]);
 const chat=new ConsultationChatService(f.db);
 await assert.rejects(()=>chat.list({kind:"pandit",userId:"pandit-1"},"123e4567-e89b-42d3-a456-426614174000"),ForbiddenException);
});
test("phone numbers, emails and external messaging contacts are blocked before storage",async()=>{
 const f=makeDb([session]);
 const chat=new ConsultationChatService(f.db);
 for(const text of ["Call me at 9876543210","mail me test@example.com","WhatsApp me at wa.me/919876543210","Telegram @myhandle"]){
  await assert.rejects(()=>chat.send({kind:"customer",userId:"customer-1"},"123e4567-e89b-42d3-a456-426614174000",text),BadRequestException);
 }
 assert.equal(f.calls.length,0);
});
test("message length and empty messages are validated",async()=>{
 const f=makeDb([session]);
 const chat=new ConsultationChatService(f.db);
 await assert.rejects(()=>chat.send({kind:"customer",userId:"customer-1"},"123e4567-e89b-42d3-a456-426614174000","  "),BadRequestException);
 await assert.rejects(()=>chat.send({kind:"customer",userId:"customer-1"},"123e4567-e89b-42d3-a456-426614174000","x".repeat(2001)),BadRequestException);
});
