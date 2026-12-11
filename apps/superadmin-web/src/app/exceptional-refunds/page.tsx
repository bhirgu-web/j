"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type CaseRow = {
  id:string; status:string; requested_amount_paise:number; approved_amount_paise:number;
  reason:string; evidence_reference:string; funding_linkage_evidence:string; review_reason:string|null;
  created_at:string; reviewed_at:string|null; customer_name:string; customer_phone:string|null;
  payment_id:string; payment_attempt_id:string; original_provider:string; original_provider_order_id:string;
  original_provider_payment_id:string; captured_amount_snapshot_paise:number;
  booking_id:string; consultation_transaction_id:string; submitted_by:string; reviewed_by:string|null;
  execution_refund_id:string|null; execution_status:string|null; provider_refund_id:string|null; execution_provider:string|null;
};
const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(paise/100);

export default function ExceptionalRefundsPage(){
  const router=useRouter();
  const [rows,setRows]=useState<CaseRow[]>([]);
  const [reasons,setReasons]=useState<Record<string,string>>({});
  const [partial,setPartial]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function api(path:string,init:RequestInit={}){
    const response=await fetch(`/api/admin${path}`,{...init,headers:{"Content-Type":"application/json",...(init.headers??{})}});
    const data=await response.json().catch(()=>({}));
    if(response.status===401){router.replace("/login");throw new Error("Super Admin session expired.");}
    if(!response.ok)throw new Error(data.message??"Request could not be completed.");
    return data;
  }
  async function load(){
    setError("");
    try{setRows(await api("/refund-review-cases"));}
    catch(e){setError(e instanceof Error?e.message:"Cases could not be loaded.");}
  }
  useEffect(()=>{void load();},[]);

  async function executeRefund(row:CaseRow){
    if(!window.confirm("Original captured gateway par approved refund request bhejein? Is action ko reverse nahi kiya ja sakta."))return;
    setBusy(row.id);setError("");setNotice("");
    try{
      const result=await api(`/refund-review-cases/${row.id}/execute`,{method:"POST"});
      setNotice(`Refund request status: ${result.status}. Provider: ${result.provider??row.original_provider}. Pending/unknown ka matlab refund complete nahi hua.`);
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Refund request execute nahi hua.");}
    finally{setBusy("");}
  }
  async function reconcileRefund(row:CaseRow){
    if(!row.execution_refund_id)return;
    setBusy(row.id);setError("");setNotice("");
    try{
      const result=await api(`/refund-review-cases/execution/${row.execution_refund_id}/reconcile`,{method:"POST"});
      setNotice(`Provider reconciliation: ${result.status}. Final: ${result.final?"Yes":"No"}.`);
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Provider status reconcile nahi hua.");}
    finally{setBusy("");}
  }

  async function decide(row:CaseRow,status:"in_review"|"approved"|"partially_approved"|"rejected",approvedAmountPaise=0){
    const reason=reasons[row.id]?.trim()??"";
    if(status!=="in_review"&&reason.length<10){setError("Final decision ke liye kam se kam 10 characters ka reason likhein.");return;}
    setBusy(row.id);setError("");setNotice("");
    try{
      await api(`/refund-review-cases/${row.id}/decision`,{method:"PATCH",body:JSON.stringify({status,approvedAmountPaise,reviewReason:reason})});
      setNotice(status==="in_review"?"Case review mein le liya gaya.":"Decision record ho gaya. Gateway refund abhi execute nahi hua.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Decision save nahi hua.");}
    finally{setBusy("");}
  }
  function submitPartial(e:FormEvent<HTMLFormElement>,row:CaseRow){
    e.preventDefault();
    const rupees=Number(partial[row.id]);
    if(!Number.isFinite(rupees)||rupees<=0){setError("Valid partial amount enter karein.");return;}
    const paise=Math.round(rupees*100);
    if(paise>=Number(row.requested_amount_paise)){setError("Partial amount requested amount se kam hona chahiye.");return;}
    void decide(row,"partially_approved",paise);
  }

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>SUPER ADMIN</small></span></a>
      <div className="admin-side-label">FINANCIAL CONTROL</div>
      <a href="/">▦　Overview</a>
      <a className="admin-side-active" href="/exceptional-refunds">₹　Exceptional Refund Review</a>
      <div className="admin-sidebar-bottom"><span>Restricted workflow</span><strong>Super Admin only</strong><small>Review does not initiate payment</small></div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><span className="admin-eyebrow">NON-TANGIBLE SERVICE EXCEPTIONS</span><h1>Exceptional Consultation Refunds</h1></div><button className="admin-ghost" onClick={()=>void load()}>Refresh</button></header>
      <div className="admin-welcome"><div><span className="admin-eyebrow">SUPER ADMIN DECISION QUEUE</span><h2>Spent consultation charges</h2><p>सामान्य Admin इस राशि का refund approve नहीं कर सकता। हर request का अलग review आवश्यक है।</p></div><span className="admin-welcome-symbol">₹</span></div>
      <p className="admin-muted">यहाँ approve / reject / partial approve करने से केवल decision record होगा। Cashfree/Razorpay पर कोई refund अपने-आप नहीं भेजा जाएगा।</p>
      {error&&<p className="admin-error admin-alert">{error}</p>}
      {notice&&<p className="admin-success">{notice}</p>}
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><span className="admin-eyebrow">CASE REGISTER</span><h2>Review cases ({rows.length})</h2></div></div>
        {!rows.length&&!error&&<p className="admin-muted">अभी कोई exceptional refund case submit नहीं हुआ है।</p>}
        <div className="admin-cms-list">
          {rows.map(row=><article key={row.id} style={{display:"block",padding:"22px",marginBottom:"16px"}}>
            <div style={{display:"flex",justifyContent:"space-between",gap:"12px",flexWrap:"wrap"}}>
              <div><strong>{row.customer_name}</strong><small>{row.customer_phone??"Phone not available"} · Case {row.id}</small></div>
              <span className={["approved","partially_approved"].includes(row.status)?"status-active":row.status==="rejected"?"status-suspended":"admin-role-pill"}>{row.status.replaceAll("_"," ")}</span>
            </div>
            <div className="admin-stat-grid" style={{marginTop:"14px"}}>
              <article><span>Requested</span><strong>{money(Number(row.requested_amount_paise))}</strong></article>
              <article><span>Approved</span><strong>{money(Number(row.approved_amount_paise))}</strong></article>
              <article><span>Original capture</span><strong>{money(Number(row.captured_amount_snapshot_paise))}</strong></article>
              <article><span>Gateway</span><strong>{row.original_provider}</strong></article>
            </div>
            <p><b>Customer reason:</b> {row.reason}</p>
            <p><b>Evidence:</b> {row.evidence_reference}</p>
            <p><b>Recharge-to-consultation linkage:</b> {row.funding_linkage_evidence}</p>
            <p><b>Original provider order/payment:</b> {row.original_provider_order_id} / {row.original_provider_payment_id}</p>
            <p><b>Payment / attempt / booking / consultation ledger:</b> {row.payment_id} / {row.payment_attempt_id} / {row.booking_id} / {row.consultation_transaction_id}</p>
            {row.review_reason&&<p><b>Decision reason:</b> {row.review_reason}</p>}
            {row.execution_refund_id&&<p><b>Gateway refund record:</b> {row.execution_refund_id} · {row.execution_provider} · {row.execution_status} · Provider refund ID: {row.provider_refund_id??"Not yet received"}</p>}
            {(row.status==="approved"||row.status==="partially_approved")&&<div style={{borderTop:"1px solid var(--admin-border,#ddd)",paddingTop:"14px",marginTop:"14px",display:"flex",gap:"8px",flexWrap:"wrap"}}>
              {!row.execution_refund_id&&<button className="admin-table-action" disabled={busy===row.id} onClick={()=>void executeRefund(row)}>Execute Provider Refund</button>}
              {row.execution_refund_id&&row.execution_status!=="processed"&&row.execution_status!=="failed"&&row.execution_status!=="cancelled"&&<button className="admin-table-action" disabled={busy===row.id} onClick={()=>void reconcileRefund(row)}>Reconcile Original Gateway</button>}
            </div>}
            {["submitted","in_review"].includes(row.status)&&<div style={{borderTop:"1px solid var(--admin-border,#ddd)",paddingTop:"14px",marginTop:"14px"}}>
              <label style={{display:"block",marginBottom:"8px"}}>Super Admin review reason<textarea value={reasons[row.id]??""} onChange={e=>setReasons(v=>({...v,[row.id]:e.target.value}))} rows={3} placeholder="Decision ka reason / review note..." /></label>
              <div style={{display:"flex",gap:"8px",flexWrap:"wrap",marginBottom:"12px"}}>
                <button className="admin-table-action" disabled={busy===row.id} onClick={()=>void decide(row,"in_review")}>Mark In Review</button>
                <button className="admin-table-action" disabled={busy===row.id} onClick={()=>void decide(row,"approved",Number(row.requested_amount_paise))}>Approve Full</button>
                <button className="admin-table-action" disabled={busy===row.id} onClick={()=>void decide(row,"rejected",0)}>Reject</button>
              </div>
              <form onSubmit={e=>submitPartial(e,row)} style={{display:"flex",gap:"8px",alignItems:"end",flexWrap:"wrap"}}>
                <label>Partial approval (₹)<input type="number" min="0.01" step="0.01" max={(Number(row.requested_amount_paise)-1)/100} value={partial[row.id]??""} onChange={e=>setPartial(v=>({...v,[row.id]:e.target.value}))} placeholder="Amount in INR"/></label>
                <button className="admin-table-action" disabled={busy===row.id}>Approve Partial</button>
              </form>
            </div>}
            {row.status==="approved"||row.status==="partially_approved"||row.status==="rejected"?<small>Final decision is locked. Any reconsideration must be a new, separately evidenced case.</small>:null}
          </article>)}
        </div>
      </section>
    </section>
  </main>;
}
