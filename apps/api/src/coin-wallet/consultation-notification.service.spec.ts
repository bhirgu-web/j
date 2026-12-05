import { strict as assert } from "node:assert";
import { test } from "node:test";
import { NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { ConsultationNotificationService } from "./consultation-notification.service";

function fixture(rows:unknown[]=[]){
 const calls:{sql:string;values:unknown[]}[]=[];
 const db={query:async(sql:string,values:unknown[]=[])=>{calls.push({sql,values});return {rows,rowCount:rows.length};}};
 return {service:new ConsultationNotificationService(db as unknown as DatabaseService),calls};
}
test("notification inbox is scoped to authenticated recipient and returns only safe event fields",async()=>{
 const row={id:"notice-1",read_at:null,created_at:new Date(),event_type:"balance_warning",payload:{balanceCoins:"3"},booking_id:"booking-1",session_id:"session-1",booking_number:"KFJ-1"};
 const f=fixture([row]);
 const result=await f.service.listForUser("user-customer");
 assert.equal(result[0].type,"balance_warning");
 assert.deepEqual(f.calls[0].values,["user-customer"]);
 assert.match(f.calls[0].sql,/n\.recipient_user_id=\$1/);
 assert.match(f.calls[0].sql,/LIMIT 50/);
});
test("mark read updates only the authenticated recipient's notification",async()=>{
 const f=fixture([{id:"notice-1",read_at:new Date()}]);
 const result=await f.service.markRead("user-1","123e4567-e89b-42d3-a456-426614174000");
 assert.equal(result.success,true);
 assert.deepEqual(f.calls[0].values,["123e4567-e89b-42d3-a456-426614174000","user-1"]);
 assert.match(f.calls[0].sql,/recipient_user_id=\$2/);
});
test("invalid notification identifiers are rejected",async()=>{
 const f=fixture();
 await assert.rejects(()=>f.service.markRead("user-1","not-a-uuid"));
 assert.equal(f.calls.length,0);
});
test("another user's notification cannot be marked read",async()=>{
 const f=fixture([]);
 await assert.rejects(()=>f.service.markRead("user-1","123e4567-e89b-42d3-a456-426614174000"),NotFoundException);
});
