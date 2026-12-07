import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ExceptionalRefundReviewService } from "./exceptional-refund-review.service";

const actor="11111111-1111-4111-8111-111111111111";
const payment="22222222-2222-4222-8222-222222222222";
const attempt="33333333-3333-4333-8333-333333333333";
const debit="44444444-4444-4444-8444-444444444444";
const caseId="55555555-5555-4555-8555-555555555555";
const validSubmit={paymentId:payment,paymentAttemptId:attempt,consultationTransactionId:debit,requestedAmountPaise:5000,reason:"Customer reports a serious service issue.",evidenceReference:"support-ticket-123",fundingLinkageEvidence:"Support reviewed the recharge and wallet ledger with the customer."};

test("submission binds recharge, captured attempt and consultation debit in one parameterized insert",async()=>{
  let captured:{sql:string;values:unknown[]}|undefined;
  const db={query:async(sql:string,values:unknown[])=>{captured={sql,values};return {rowCount:1,rows:[{id:caseId,status:"submitted"}]};}};
  const service=new ExceptionalRefundReviewService(db as never);
  const result=await service.submit(actor,validSubmit);
  assert.equal(result.id,caseId);
  assert.match(captured!.sql,/JOIN payment_attempts/);
  assert.match(captured!.sql,/JOIN inr_wallet_transactions/);
  assert.match(captured!.sql,/SUM\(tx.amount_paise\)/);
  assert.deepEqual(captured!.values,[payment,attempt,debit,5000,validSubmit.reason,validSubmit.evidenceReference,validSubmit.fundingLinkageEvidence,actor,null]);
});

test("customer submission binds the authenticated customer id into ownership verification",async()=>{
  let captured:{sql:string;values:unknown[]}|undefined;
  const db={query:async(sql:string,values:unknown[])=>{captured={sql,values};return {rowCount:1,rows:[{id:caseId,status:"submitted"}]};}};
  const service=new ExceptionalRefundReviewService(db as never);
  await service.submit(actor,validSubmit,actor);
  assert.match(captured!.sql,/p.customer_id=\$9/);
  assert.equal(captured!.values[8],actor);
});

test("submission rejects invalid amount before database access",async()=>{
  let calls=0;const db={query:async()=>{calls++;return {rowCount:1,rows:[{}]};}};
  const service=new ExceptionalRefundReviewService(db as never);
  await assert.rejects(()=>service.submit(actor,{...validSubmit,requestedAmountPaise:1.5}),BadRequestException);
  assert.equal(calls,0);
});

test("submission rejects malformed payment identifiers",async()=>{
  const db={query:async()=>({rowCount:1,rows:[{}]})};
  const service=new ExceptionalRefundReviewService(db as never);
  await assert.rejects(()=>service.submit(actor,{...validSubmit,paymentId:"not-a-uuid"}),BadRequestException);
});

test("partial decision requires a positive integer paise amount and reason",async()=>{
  let calls=0;const db={query:async()=>{calls++;return {rowCount:1,rows:[{}]};}};
  const service=new ExceptionalRefundReviewService(db as never);
  await assert.rejects(()=>service.decide(actor,caseId,{status:"partially_approved",approvedAmountPaise:0,reviewReason:"valid enough reason"}),BadRequestException);
  await assert.rejects(()=>service.decide(actor,caseId,{status:"approved",approvedAmountPaise:100,reviewReason:"short"}),BadRequestException);
  assert.equal(calls,0);
});

test("valid partial decision records the acting Super Admin and leaves final enforcement to PostgreSQL",async()=>{
  let captured:{sql:string;values:unknown[]}|undefined;
  const db={query:async(sql:string,values:unknown[])=>{captured={sql,values};return {rowCount:1,rows:[{id:caseId,status:"partially_approved",approved_amount_paise:2500}]};}};
  const service=new ExceptionalRefundReviewService(db as never);
  const result=await service.decide(actor,caseId,{status:"partially_approved",approvedAmountPaise:2500,reviewReason:"Partial approval after evidence review."});
  assert.equal(result.status,"partially_approved");
  assert.deepEqual(captured!.values,[caseId,"partially_approved",2500,actor,"Partial approval after evidence review."]);
  assert.match(captured!.sql,/updated_by=\$4/);
});

test("decision cannot update a missing or already-final case",async()=>{
  const db={query:async()=>({rowCount:0,rows:[]})};
  const service=new ExceptionalRefundReviewService(db as never);
  await assert.rejects(()=>service.decide(actor,caseId,{status:"rejected",approvedAmountPaise:0,reviewReason:"Rejected after full review."}),NotFoundException);
});

test("Admin escalation only moves a submitted claim into the Super Admin review queue",async()=>{
  let captured:{sql:string;values:unknown[]}|undefined;
  const db={query:async(sql:string,values:unknown[])=>{captured={sql,values};return {rowCount:1,rows:[{id:caseId,status:"in_review"}]};}};
  const service=new ExceptionalRefundReviewService(db as never);
  const result=await service.escalate(actor,caseId);
  assert.equal(result.status,"in_review");
  assert.deepEqual(captured!.values,[caseId,actor]);
  assert.match(captured!.sql,/status='submitted'/);
});

test("Admin queue query returns only submitted cases",async()=>{
  let query="";
  const db={query:async(sql:string)=>{query=sql;return {rowCount:0,rows:[]};}};
  const service=new ExceptionalRefundReviewService(db as never);
  await service.listAdminQueue();
  assert.match(query,/WHERE c.status='submitted'/);
});

test("customer claim source groups per-minute debits into one booking total",async()=>{
  const queries:string[]=[];
  const db={query:async(sql:string)=>{
    queries.push(sql);
    if(sql.includes("FROM payments p"))return {rowCount:0,rows:[]};
    return {rowCount:1,rows:[{id:debit,booking_id:caseId,amount_paise:"70000",reason:"consultation_minute",created_at:"2026-12-07T10:00:00Z"}]};
  }};
  const service=new ExceptionalRefundReviewService(db as never);
  const result=await service.listCustomerSources(actor);
  assert.match(queries[1],/GROUP BY booking_id/);
  assert.equal(result.consultationDebits[0].bookingId,caseId);
  assert.equal(result.consultationDebits[0].amountPaise,70000);
});
