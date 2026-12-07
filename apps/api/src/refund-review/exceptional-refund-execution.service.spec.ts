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


test("Cashfree refund webhook rejects an invalid signature before database access",async()=>{
  const prior=process.env.CASHFREE_WEBHOOK_SECRET;
  process.env.CASHFREE_WEBHOOK_SECRET="cashfree-test-secret";
  let calls=0;
  const db={query:async()=>{calls++;return {rowCount:0,rows:[]};}};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    await assert.rejects(()=>service.handleCashfreeRefundWebhook({
      rawBody:Buffer.from(JSON.stringify({type:"REFUND_STATUS_WEBHOOK"})),
      signature:"AA==",timestamp:"1700000000",eventId:"cashfree-event-1"
    }),BadRequestException);
    assert.equal(calls,0);
  }finally{
    if(prior===undefined)delete process.env.CASHFREE_WEBHOOK_SECRET;
    else process.env.CASHFREE_WEBHOOK_SECRET=prior;
  }
});

test("Cashfree refund webhook verifies signature, original payment lineage and INR paise amount",async()=>{
  const prior=process.env.CASHFREE_WEBHOOK_SECRET;
  process.env.CASHFREE_WEBHOOK_SECRET="cashfree-test-secret";
  const timestamp="1700000000";
  const rawBody=Buffer.from(JSON.stringify({type:"REFUND_STATUS_WEBHOOK",data:{refund:{
    refund_id:"KPFJREFUND001",order_id:"cf-order-001",cf_payment_id:"cf-payment-001",
    refund_amount:12.34,refund_currency:"INR",refund_status:"SUCCESS"
  }}}));
  const signature=createHmac("sha256","cashfree-test-secret").update(timestamp+rawBody.toString("utf8")).digest("base64");
  const calls:string[]=[];
  const refundRow={id:"77777777-7777-4777-8777-777777777777",payment_id:"88888888-8888-4888-8888-888888888888",
    payment_attempt_id:"99999999-9999-4999-8999-999999999999",provider:"cashfree",provider_refund_id:"KPFJREFUND001",
    amount_paise:"1234",status:"pending",idempotency_key:"kpfj-refund-test",
    original_provider_order_id:"cf-order-001",original_provider_payment_id:"cf-payment-001",
    exceptional_case_id:"55555555-5555-4555-8555-555555555555"};
  const db={query:async(sql:string)=>{
    calls.push(sql);
    if(sql.includes("INSERT INTO payment_webhook_events"))
      return {rowCount:1,rows:[{id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",payload_sha256:"hash",processing_status:"received"}]};
    if(sql.includes("FROM payment_refunds r"))
      return {rowCount:1,rows:[refundRow]};
    return {rowCount:1,rows:[]};
  }};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    const result=await service.handleCashfreeRefundWebhook({rawBody,signature,timestamp,eventId:"cashfree-event-verified"});
    assert.deepEqual(result,{received:true,refundId:refundRow.id,status:"processed"});
    assert.equal(calls.length,4);
    assert.ok(calls.some(sql=>sql.includes("UPDATE payment_refunds")));
    assert.ok(calls.some(sql=>sql.includes("UPDATE payment_webhook_events")));
  }finally{
    if(prior===undefined)delete process.env.CASHFREE_WEBHOOK_SECRET;
    else process.env.CASHFREE_WEBHOOK_SECRET=prior;
  }
});
