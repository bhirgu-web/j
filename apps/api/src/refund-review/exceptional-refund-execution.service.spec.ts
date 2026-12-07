import assert from "node:assert/strict";
import test from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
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
