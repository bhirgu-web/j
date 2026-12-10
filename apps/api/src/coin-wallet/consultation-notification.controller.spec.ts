import { strict as assert } from "node:assert";
import { test } from "node:test";
import { JyotishiConsultationNotificationController } from "./consultation-notification.controller";

test("Jyotishi notification inbox uses only the authenticated Jyotishi identity", async () => {
  const calls:unknown[][]=[];
  const service={
    listForUser:async(userId:string)=>{calls.push(["list",userId]);return [];},
    markRead:async(userId:string,notificationId:string)=>{calls.push(["read",userId,notificationId]);return {success:true};},
  };
  const controller=new JyotishiConsultationNotificationController(service as never);
  await controller.list({jyotishiUser:{id:"jyotishi-user-1"}});
  await controller.markRead({jyotishiUser:{id:"jyotishi-user-1"}},"123e4567-e89b-42d3-a456-426614174000");
  assert.deepEqual(calls,[
    ["list","jyotishi-user-1"],
    ["read","jyotishi-user-1","123e4567-e89b-42d3-a456-426614174000"],
  ]);
});
