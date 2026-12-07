import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { createHmac } from "node:crypto";
import { ExceptionalRefundExecutionService } from "./exceptional-refund-execution.service";

const caseId="55555555-5555-4555-8555-555555555555";

test("refund execution is disabled by default and makes no database/provider call",async()=>{
  const prior=process.env.KPFJ_REFUND_EXECUTION_ENABLED;
  delete process.env.KPFJ_REFUND_EXECUTION_ENABLED;
  let calls=0;
  const db={query:async()=>{calls++;return {rowCount:0,rows:[]};},getPool:()=>{calls++;throw new Error("pool must not be opened");}};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    await assert.rejects(()=>service.execute(caseId,"11111111-1111-4111-8111-111111111111"),ServiceUnavailableException);
    assert.equal(calls,0);
  }finally{
    if(prior===undefined)delete process.env.KPFJ_REFUND_EXECUTION_ENABLED;
    else process.env.KPFJ_REFUND_EXECUTION_ENABLED=prior;
  }
});

test("refund reconciliation is also disabled unless the execution gate is explicitly enabled",async()=>{
  const prior=process.env.KPFJ_REFUND_EXECUTION_ENABLED;
  delete process.env.KPFJ_REFUND_EXECUTION_ENABLED;
  let calls=0;
  const db={query:async()=>{calls++;return {rowCount:0,rows:[]};}};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    await assert.rejects(()=>service.reconcile("66666666-6666-4666-8666-666666666666"),ServiceUnavailableException);
    assert.equal(calls,0);
  }finally{
    if(prior===undefined)delete process.env.KPFJ_REFUND_EXECUTION_ENABLED;
    else process.env.KPFJ_REFUND_EXECUTION_ENABLED=prior;
  }
});


test("Razorpay refund webhook rejects invalid signatures before database access",async()=>{
  const prior=process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET="test-webhook-secret";
  let calls=0;
  const db={query:async()=>{calls++;return {rowCount:0,rows:[]};}};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    await assert.rejects(()=>service.handleRazorpayRefundWebhook({
      rawBody:Buffer.from(JSON.stringify({event:"refund.processed"})),
      signature:"00".repeat(32),eventId:"event-test-1"
    }),BadRequestException);
    assert.equal(calls,0);
  }finally{
    if(prior===undefined)delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET=prior;
  }
});

test("Razorpay refund webhook fails closed when its dedicated secret is absent",async()=>{
  const prior=process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  let calls=0;
  const db={query:async()=>{calls++;return {rowCount:0,rows:[]};}};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    await assert.rejects(()=>service.handleRazorpayRefundWebhook({
      rawBody:Buffer.from("{}"),signature:"",eventId:""
    }),ServiceUnavailableException);
    assert.equal(calls,0);
  }finally{
    if(prior===undefined)delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET=prior;
  }
});
