import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { createHash, createHmac } from "node:crypto";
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
      rawBody:Buffer.from(JSON.stringify({event:"refund.processed",payload:{refund:{entity:{id:"rfnd-1",payment_id:"pay-1",currency:"INR",amount:100}},payment:{entity:{id:"pay-1"}}}})),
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
  const timestamp=String(Date.now());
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
      return {rowCount:1,rows:[{id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}]};
    if(sql.includes("UPDATE payment_webhook_events SET processing_status='processing'"))
      return {rowCount:1,rows:[{id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}]};
    if(sql.includes("FROM payment_refunds r"))
      return {rowCount:1,rows:[refundRow]};
    return {rowCount:1,rows:[]};
  }};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    const result=await service.handleCashfreeRefundWebhook({rawBody,signature,timestamp,eventId:"cashfree-event-verified"});
    assert.deepEqual(result,{received:true,refundId:refundRow.id,status:"processed"});
    assert.equal(calls.length,5);
    assert.ok(calls.some(sql=>sql.includes("UPDATE payment_refunds")));
    assert.ok(calls.some(sql=>sql.includes("UPDATE payment_webhook_events")));
  }finally{
    if(prior===undefined)delete process.env.CASHFREE_WEBHOOK_SECRET;
    else process.env.CASHFREE_WEBHOOK_SECRET=prior;
  }
});


function executionDb(provider:"cashfree"|"razorpay") {
  const refundId="77777777-7777-4777-8777-777777777777";
  const paymentId="88888888-8888-4888-8888-888888888888";
  const attemptId="99999999-9999-4999-8999-999999999999";
  const orderId=provider==="cashfree"?"cf-order-sandbox-001":"rzp-order-sandbox-001";
  const paymentRef=provider==="cashfree"?"cf-payment-sandbox-001":"pay_sandbox_001";
  const providerRefundId=provider==="cashfree"?"KPFJ"+caseId.replace(/-/g,"").toUpperCase():"";
  const refundRow={id:refundId,payment_id:paymentId,payment_attempt_id:attemptId,provider,
    provider_refund_id:providerRefundId||null,amount_paise:"1234",status:"created",
    idempotency_key:"kpfj-exceptional-555555555555455585555555555555",
    original_provider_order_id:orderId,original_provider_payment_id:paymentRef,exceptional_case_id:caseId};
  const queries:string[]=[];
  const client={
    query:async(sql:string)=>{
      queries.push(sql);
      if(sql.includes("FROM payment_refunds r WHERE r.exceptional_case_id"))
        return {rowCount:0,rows:[]};
      if(sql.includes("FROM exceptional_consultation_refund_cases"))
        return {rowCount:1,rows:[{id:caseId,status:"approved",payment_id:paymentId,payment_attempt_id:attemptId,
          original_provider:provider,original_provider_order_id:orderId,original_provider_payment_id:paymentRef,
          approved_amount_paise:"1234",captured_amount_snapshot_paise:"5000",review_reason:"Verified sandbox test case"}]};
      if(sql.includes("INSERT INTO payment_refunds"))
        return {rowCount:1,rows:[refundRow]};
      return {rowCount:1,rows:[]};
    },
    release:()=>{}
  };
  const db={
    getPool:()=>({connect:async()=>client}),
    query:async(sql:string)=>{queries.push(sql);return {rowCount:1,rows:[]};}
  };
  return {db,queries,refundRow,orderId,paymentRef,providerRefundId};
}

test("Cashfree sandbox execution sends one INR refund against the original order and verifies response",async()=>{
  const envKeys=["KPFJ_REFUND_EXECUTION_ENABLED","KPFJ_REFUND_LIVE_ENABLED","CASHFREE_CLIENT_ID","CASHFREE_CLIENT_SECRET","CASHFREE_ENVIRONMENT","CASHFREE_API_VERSION"];
  const prior=Object.fromEntries(envKeys.map(k=>[k,process.env[k]]));
  const originalFetch=globalThis.fetch;
  const fixture=executionDb("cashfree");
  let request:{url:string;init?:RequestInit}|undefined;
  Object.assign(process.env,{KPFJ_REFUND_EXECUTION_ENABLED:"true",KPFJ_REFUND_LIVE_ENABLED:"false",
    CASHFREE_CLIENT_ID:"sandbox-client",CASHFREE_CLIENT_SECRET:"sandbox-secret",
    CASHFREE_ENVIRONMENT:"sandbox",CASHFREE_API_VERSION:"2025-01-01"});
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
    request={url:String(input),init};
    return new Response(JSON.stringify([{refund_id:fixture.providerRefundId,order_id:fixture.orderId,
      refund_amount:12.34,refund_currency:"INR",refund_status:"PENDING"}]),{status:200});
  }) as typeof fetch;
  try{
    const service=new ExceptionalRefundExecutionService(fixture.db as never);
    const result=await service.execute(caseId,"11111111-1111-4111-8111-111111111111");
    assert.equal(result.status,"pending");
    assert.equal(request?.url,"https://sandbox.cashfree.com/pg/orders/"+fixture.orderId+"/refunds");
    assert.equal(request?.init?.method,"POST");
    assert.equal((request?.init?.headers as Record<string,string>)["x-idempotency-key"],fixture.refundRow.idempotency_key);
    const body=JSON.parse(String(request?.init?.body));
    assert.equal(body.refund_amount,12.34);
    assert.equal(body.refund_id,fixture.providerRefundId);
    assert.ok(fixture.queries.some(q=>q.includes("UPDATE payment_refunds")));
  }finally{
    globalThis.fetch=originalFetch;
    for(const key of envKeys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}
  }
});

test("Razorpay sandbox execution uses original captured payment ID and integer paise idempotency",async()=>{
  const envKeys=["KPFJ_REFUND_EXECUTION_ENABLED","KPFJ_REFUND_LIVE_ENABLED","RAZORPAY_KEY_ID","RAZORPAY_KEY_SECRET"];
  const prior=Object.fromEntries(envKeys.map(k=>[k,process.env[k]]));
  const originalFetch=globalThis.fetch;
  const fixture=executionDb("razorpay");
  let request:{url:string;init?:RequestInit}|undefined;
  Object.assign(process.env,{KPFJ_REFUND_EXECUTION_ENABLED:"true",KPFJ_REFUND_LIVE_ENABLED:"false",
    RAZORPAY_KEY_ID:"rzp_test_sandbox",RAZORPAY_KEY_SECRET:"sandbox-secret"});
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
    request={url:String(input),init};
    return new Response(JSON.stringify({id:"rfnd_sandbox_001",payment_id:fixture.paymentRef,
      amount:1234,currency:"INR",status:"pending"}),{status:200});
  }) as typeof fetch;
  try{
    const service=new ExceptionalRefundExecutionService(fixture.db as never);
    const result=await service.execute(caseId,"11111111-1111-4111-8111-111111111111");
    assert.equal(result.status,"pending");
    assert.equal(request?.url,"https://api.razorpay.com/v1/payments/"+fixture.paymentRef+"/refund");
    assert.equal(request?.init?.method,"POST");
    assert.equal((request?.init?.headers as Record<string,string>)["X-Refund-Idempotency"],fixture.refundRow.idempotency_key);
    assert.deepEqual(JSON.parse(String(request?.init?.body)),{
      amount:1234,notes:{platform:"Karma Phal Jyotish",refund_reference:fixture.refundRow.id}
    });
  }finally{
    globalThis.fetch=originalFetch;
    for(const key of envKeys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}
  }
});


test("atomic refund claim transitions created to pending exactly once",async()=>{
  let sql="";
  let params:unknown[]=[];
  const db={query:async(statement:string,values:unknown[])=>{
    sql=statement;params=values;
    return {rowCount:1,rows:[{id:"refund-claim-1"}]};
  }};
  const service=new ExceptionalRefundExecutionService(db as never);
  const claimed=await (service as unknown as {claimExecution(id:string):Promise<boolean>}).claimExecution("refund-claim-1");
  assert.equal(claimed,true);
  assert.match(sql,/UPDATE payment_refunds/i);
  assert.match(sql,/SET status\s*=\s*'pending'/i);
  assert.match(sql,/WHERE id\s*=\s*\$1 AND status\s*=\s*'created'/i);
  assert.match(sql,/RETURNING id/i);
  assert.deepEqual(params,["refund-claim-1"]);
});

test("a competing execution loses the atomic claim and cannot send another provider request",async()=>{
  const db={query:async()=>({rowCount:0,rows:[]})};
  const service=new ExceptionalRefundExecutionService(db as never);
  const claimed=await (service as unknown as {claimExecution(id:string):Promise<boolean>}).claimExecution("refund-claim-1");
  assert.equal(claimed,false);
});


test("Cashfree refund webhook replay with the same event ID and payload is acknowledged without reprocessing",async()=>{
  const prior=process.env.CASHFREE_WEBHOOK_SECRET;
  process.env.CASHFREE_WEBHOOK_SECRET="cashfree-webhook-test-secret";
  const rawBody=Buffer.from(JSON.stringify({type:"REFUND_STATUS_WEBHOOK",data:{refund:{refund_id:"KPFJ-1",order_id:"order-1",cf_payment_id:"payment-1",refund_amount:1,refund_currency:"INR",refund_status:"SUCCESS"}}}));
  const timestamp=String(Date.now());
  const signature=createHmac("sha256",process.env.CASHFREE_WEBHOOK_SECRET)
    .update(timestamp+rawBody.toString("utf8")).digest("base64");
  const calls:string[]=[];
  const db={query:async(sql:string)=>{
    calls.push(sql);
    if(sql.includes("INSERT INTO payment_webhook_events"))return {rowCount:0,rows:[]};
    if(sql.includes("SELECT id,payload_sha256,processing_status FROM payment_webhook_events"))
      return {rowCount:1,rows:[{id:"webhook-1",payload_sha256:createHash("sha256").update(rawBody).digest("hex"),processing_status:"processed"}]};
    throw new Error("A processed duplicate must not reach refund lookup or persistence.");
  }};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    const result=await service.handleCashfreeRefundWebhook({rawBody,signature,timestamp,eventId:"cashfree-event-duplicate"});
    assert.deepEqual(result,{received:true,duplicate:true});
    assert.equal(calls.length,2);
  }finally{
    if(prior===undefined)delete process.env.CASHFREE_WEBHOOK_SECRET;
    else process.env.CASHFREE_WEBHOOK_SECRET=prior;
  }
});

test("Razorpay webhook completion clears the processing lease and error marker",async()=>{
  const prior=process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET="razorpay-webhook-test-secret";
  const rawBody=Buffer.from(JSON.stringify({event:"refund.processed",payload:{refund:{entity:{
    id:"rfnd-complete-1",payment_id:"pay-complete-1",amount:1234,currency:"INR",
    notes:{refund_reference:"77777777-7777-4777-8777-777777777777"}}},payment:{entity:{id:"pay-complete-1"}}}}));
  const signature=createHmac("sha256",process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
  const refund={id:"77777777-7777-4777-8777-777777777777",payment_id:"payment-internal-1",
    payment_attempt_id:"attempt-1",provider:"razorpay" as const,provider_refund_id:null,
    amount_paise:"1234",status:"pending",idempotency_key:"stable-key",
    original_provider_order_id:"order-1",original_provider_payment_id:"pay-complete-1",
    exceptional_case_id:caseId};
  const calls:string[]=[];
  const db={query:async(sql:string)=>{
    calls.push(sql);
    if(sql.includes("INSERT INTO payment_webhook_events"))return {rowCount:1,rows:[{id:"webhook-new"}]};
    if(sql.includes("UPDATE payment_webhook_events SET processing_status='processing'"))return {rowCount:1,rows:[{id:"webhook-new"}]};
    if(sql.includes("FROM payment_refunds r"))return {rowCount:1,rows:[refund]};
    if(sql.includes("UPDATE payment_refunds SET provider_refund_id"))return {rowCount:1,rows:[]};
    if(sql.includes("UPDATE payment_webhook_events SET processing_status='processed'"))return {rowCount:1,rows:[]};
    throw new Error("Unexpected query: "+sql);
  }};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    const result=await service.handleRazorpayRefundWebhook({rawBody,signature,eventId:"razorpay-event-complete"});
    assert.equal(result.status,"processed");
    const completion=calls.find(sql=>sql.includes("UPDATE payment_webhook_events SET processing_status='processed'"));
    assert.ok(completion);
    assert.match(completion!,/processing_started_at=NULL/);
    assert.match(completion!,/processing_error_code=NULL/);
  }finally{
    if(prior===undefined)delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET=prior;
  }
});

test("Razorpay refund webhook replay with the same event ID and payload is acknowledged without reprocessing",async()=>{
  const prior=process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET="razorpay-webhook-test-secret";
  const rawBody=Buffer.from(JSON.stringify({event:"refund.processed",payload:{refund:{entity:{id:"rfnd-duplicate-1",payment_id:"pay-duplicate-1",amount:100,currency:"INR",notes:{refund_reference:"77777777-7777-4777-8777-777777777777"}}},payment:{entity:{id:"pay-duplicate-1"}}}}));
  const signature=createHmac("sha256",process.env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
  const calls:string[]=[];
  const db={query:async(sql:string)=>{
    calls.push(sql);
    if(sql.includes("INSERT INTO payment_webhook_events"))return {rowCount:0,rows:[]};
    if(sql.includes("SELECT id,payload_sha256,processing_status FROM payment_webhook_events"))
      return {rowCount:1,rows:[{id:"webhook-2",payload_sha256:createHash("sha256").update(rawBody).digest("hex"),processing_status:"processed"}]};
    throw new Error("A processed duplicate must not reach refund lookup or persistence.");
  }};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    const result=await service.handleRazorpayRefundWebhook({rawBody,signature,eventId:"razorpay-event-duplicate"});
    assert.deepEqual(result,{received:true,duplicate:true});
    assert.equal(calls.length,2);
  }finally{
    if(prior===undefined)delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET=prior;
  }
});


test("Cashfree refund webhook rejects a validly signed stale timestamp before database access",async()=>{
  const prior=process.env.CASHFREE_WEBHOOK_SECRET;
  process.env.CASHFREE_WEBHOOK_SECRET="cashfree-webhook-test-secret";
  const rawBody=Buffer.from(JSON.stringify({type:"REFUND_STATUS_WEBHOOK"}));
  const timestamp=String(Date.now()-10*60*1000);
  const signature=createHmac("sha256",process.env.CASHFREE_WEBHOOK_SECRET)
    .update(timestamp+rawBody.toString("utf8")).digest("base64");
  let dbCalls=0;
  const db={query:async()=>{dbCalls++;return {rowCount:0,rows:[]};}};
  try{
    const service=new ExceptionalRefundExecutionService(db as never);
    await assert.rejects(
      service.handleCashfreeRefundWebhook({rawBody,signature,timestamp,eventId:"stale-signed-event"}),
      BadRequestException,
    );
    assert.equal(dbCalls,0);
  }finally{
    if(prior===undefined)delete process.env.CASHFREE_WEBHOOK_SECRET;
    else process.env.CASHFREE_WEBHOOK_SECRET=prior;
  }
});

test("concurrent first-time refund creation re-reads the unique-index winner after rollback",async()=>{
  const existing={id:"refund-winner",payment_id:"payment-1",payment_attempt_id:"attempt-1",
    provider:"cashfree" as const,provider_refund_id:"KPFJ-1",amount_paise:"1234",status:"created",
    idempotency_key:"stable-key",original_provider_order_id:"order-1",
    original_provider_payment_id:"payment-ref-1",exceptional_case_id:caseId};
  const clientCalls:string[]=[];
  const client={query:async(sql:string)=>{
    clientCalls.push(sql);
    if(sql==="BEGIN"||sql==="ROLLBACK")return {rowCount:0,rows:[]};
    if(sql.includes("FROM payment_refunds r WHERE r.exceptional_case_id"))return {rowCount:0,rows:[]};
    if(sql.includes("FROM exceptional_consultation_refund_cases"))return {rowCount:1,rows:[{
      id:caseId,status:"approved",payment_id:"payment-1",payment_attempt_id:"attempt-1",
      original_provider:"cashfree",original_provider_order_id:"order-1",
      original_provider_payment_id:"payment-ref-1",approved_amount_paise:"1234",
      captured_amount_snapshot_paise:"5000",review_reason:"Approved test refund"}]};
    if(sql.includes("INSERT INTO payment_refunds")) {
      const error=Object.assign(new Error("duplicate exceptional case refund"),{
        code:"23505",constraint:"payment_refunds_exceptional_case_unique_idx"});
      throw error;
    }
    throw new Error("Unexpected transaction query");
  },release:()=>{}};
  let rereadCalls=0;
  const db={getPool:()=>({connect:async()=>client}),query:async(sql:string,values:string[])=>{
    rereadCalls++;
    assert.match(sql,/WHERE r\.exceptional_case_id=\$1/);
    assert.deepEqual(values,[caseId]);
    return {rowCount:1,rows:[existing]};
  }};
  const service=new ExceptionalRefundExecutionService(db as never);
  const result=await (service as unknown as {loadOrCreate(id:string,actor:string):Promise<typeof existing>})
    .loadOrCreate(caseId,"11111111-1111-4111-8111-111111111111");
  assert.equal(result.id,existing.id);
  assert.equal(rereadCalls,1);
  assert.ok(clientCalls.includes("ROLLBACK"));
  assert.ok(!clientCalls.some(sql=>sql.includes("INSERT INTO audit_logs")));
});


test("concurrent deliveries of the same in-flight webhook grant exactly one processing lease",async()=>{
  const rawBody=Buffer.from(JSON.stringify({event:"refund.processed",id:"same-event"}));
  const hash=createHash("sha256").update(rawBody).digest("hex");
  let updateClaims=0;
  const db={query:async(sql:string)=>{
    if(sql.includes("INSERT INTO payment_webhook_events"))return {rowCount:0,rows:[]};
    if(sql.includes("SELECT id,payload_sha256,processing_status FROM payment_webhook_events"))
      return {rowCount:1,rows:[{id:"webhook-concurrent",payload_sha256:hash,processing_status:"received"}]};
    if(sql.includes("UPDATE payment_webhook_events SET processing_status='processing'")){
      updateClaims++;
      // Simulate PostgreSQL's conditional UPDATE: only the first contender
      // can change the row from received to processing.
      return {rowCount:updateClaims===1?1:0,rows:updateClaims===1?[{id:"webhook-concurrent"}]:[]};
    }
    throw new Error("Unexpected webhook claim query");
  }};
  const service=new ExceptionalRefundExecutionService(db as never);
  const claim=(service as unknown as {claimWebhookEvent(provider:"cashfree"|"razorpay",eventKey:string,body:Buffer):Promise<{id:string;claimed:boolean}>})
    .claimWebhookEvent.bind(service);
  const results=await Promise.all([
    claim("razorpay","same-provider-event",rawBody),
    claim("razorpay","same-provider-event",rawBody),
  ]);
  assert.deepEqual(results.map(result=>result.claimed).sort(),[false,true]);
  assert.equal(updateClaims,2);
  assert.equal(results.every(result=>result.id==="webhook-concurrent"),true);
});

test("webhook claim rejects reuse of a provider event identifier with a different payload",async()=>{
  const rawBody=Buffer.from(JSON.stringify({event:"refund.processed",id:"original"}));
  const db={query:async(sql:string)=>{
    if(sql.includes("INSERT INTO payment_webhook_events"))return {rowCount:0,rows:[]};
    if(sql.includes("SELECT id,payload_sha256,processing_status FROM payment_webhook_events"))
      return {rowCount:1,rows:[{id:"webhook-conflict",payload_sha256:"0".repeat(64),processing_status:"received"}]};
    throw new Error("A conflicting payload must not attempt to claim the event.");
  }};
  const service=new ExceptionalRefundExecutionService(db as never);
  await assert.rejects(
    (service as unknown as {claimWebhookEvent(provider:"cashfree"|"razorpay",eventKey:string,body:Buffer):Promise<unknown>})
      .claimWebhookEvent("cashfree","reused-event-id",rawBody),
    ConflictException,
  );
});
