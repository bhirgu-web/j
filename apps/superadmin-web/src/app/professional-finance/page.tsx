"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Batch = {
  id:string; batchNumber:string; providerType:"pandit"|"jyotishi";
  panditName:string|null; jyotishiName:string|null; amountPaise:string;
  status:string; preparedBy:string; approvedBy:string|null;
  paidRecordedBy:string|null; paymentReference:string|null; paidAt:string|null;
  reviewReason:string|null; createdAt:string; lineCount:number;
};
const money=(paise:string)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(paise)/100);
const label=(status:string)=>({draft:"Draft",pending_review:"Pending review",approved:"Approved",paid:"Paid (recorded)",rejected:"Rejected",reversed:"Reversed"}[status]??status);

export default function ProfessionalFinancePage(){
  const router=useRouter();
  const [rows,setRows]=useState<Batch[]>([]);
  const [reasons,setReasons]=useState<Record<string,string>>({});
  const [references,setReferences]=useState<Record<string,string>>({});
  const [filter,setFilter]=useState("");
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function api(path:string,init:RequestInit={}){
    const response=await fetch("/api/admin"+path,{...init,headers:{"Content-Type":"application/json",...(init.headers??{})}});
    const data=await response.json().catch(()=>({}));
    if(response.status===401){router.replace("/login");throw new Error("Super Admin session expired.");}
    if(!response.ok)throw new Error(data.message??"Request could not be completed.");
    return data;
  }
  async function load(){
    setError("");
    try{
      const query=filter?"?status="+encodeURIComponent(filter):"";
      const result=await api("/professional-finance/settlements"+query);
      setRows(result.items??[]);
    }catch(e){setError(e instanceof Error?e.message:"Settlement ledger could not be loaded.");}
  }
  useEffect(()=>{void load();},[filter]);

  async function review(row:Batch,decision:"approve"|"reject"){
    const reason=(reasons[row.id]??"").trim();
    if(reason.length<3){setError("Approval/rejection reason at least 3 characters ka hona chahiye.");return;}
    if(!window.confirm(decision==="approve"?"Is settlement ko approve karein?":"Is settlement ko reject karke reserved earning entries release karein?"))return;
    setBusy(row.id);setError("");setNotice("");
    try{
      const result=await api("/professional-finance/settlements/"+row.id+"/review",{method:"POST",body:JSON.stringify({decision,reason})});
      setNotice("Settlement "+result.status+" record ho gaya.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Settlement review failed.");}
    finally{setBusy("");}
  }
  async function recordPayment(row:Batch){
    const paymentReference=(references[row.id]??"").trim();
    if(!paymentReference){setError("External bank transfer UTR / payment reference enter karein.");return;}
    if(!window.confirm("Confirm karein ki bank transfer pehle hi complete ho chuka hai. Yeh action sirf payment record karega; paise transfer nahi karega."))return;
    setBusy(row.id);setError("");setNotice("");
    try{
      const result=await api("/professional-finance/settlements/"+row.id+"/record-payment",{method:"POST",body:JSON.stringify({paymentReference})});
      setNotice("Payment record status: "+result.status+". No automatic payout was initiated.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Payment record failed.");}
    finally{setBusy("");}
  }

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>SUPER ADMIN</small></span></a>
      <div className="admin-side-label">FINANCIAL CONTROL</div>
      <a href="/">▦　Overview</a>
      <a className="admin-side-active" href="/professional-finance">₹　Professional Finance</a>
      <a href="/exceptional-refunds">Exceptional Refund Review</a>
      <div className="admin-sidebar-bottom"><span>Restricted workflow</span><strong>Super Admin only</strong><small>Maker-checker controls enforced by API</small></div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><span className="admin-eyebrow">PROVIDER NEUTRAL LEDGER</span><h1>Professional Finance</h1></div><button className="admin-ghost" onClick={()=>void load()}>Refresh</button></header>
      <div className="admin-welcome"><div><span className="admin-eyebrow">PANDIT & JYOTISHI SETTLEMENTS</span><h2>Settlement approval and payment record</h2><p>Approval aur payment recording ke liye separate actor required hai. Payment record karna bank transfer execute nahi karta.</p></div><span className="admin-welcome-symbol">₹</span></div>
      {error&&<p className="admin-error admin-alert">{error}</p>}
      {notice&&<p className="admin-success">{notice}</p>}
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><span className="admin-eyebrow">SETTLEMENT REGISTER</span><h2>Settlement batches ({rows.length})</h2></div>
          <select aria-label="Filter settlement status" value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">All statuses</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="paid">Paid</option><option value="rejected">Rejected</option>
          </select>
        </div>
        {!rows.length&&!error&&<p className="admin-muted">Is filter mein koi settlement batch nahi hai.</p>}
        <div className="admin-cms-list">
          {rows.map(row=><article key={row.id} style={{display:"block",padding:"22px",marginBottom:"16px"}}>
            <div style={{display:"flex",justifyContent:"space-between",gap:"12px",flexWrap:"wrap"}}>
              <div><strong>{row.batchNumber}</strong><small>{row.providerType==="pandit"?"Pandit":"Jyotishi"} · {row.panditName??row.jyotishiName??"Professional profile"} · {row.lineCount} earning entries</small></div>
              <span className={row.status==="paid"?"status-active":row.status==="rejected"?"status-suspended":"admin-role-pill"}>{label(row.status)}</span>
            </div>
            <div className="admin-stat-grid" style={{marginTop:"14px"}}>
              <article><span>Settlement amount</span><strong>{money(row.amountPaise)}</strong></article>
              <article><span>Prepared by</span><strong>{row.preparedBy.slice(0,8)}</strong></article>
              <article><span>Approved by</span><strong>{row.approvedBy?.slice(0,8)??"—"}</strong></article>
              <article><span>Payment recorder</span><strong>{row.paidRecordedBy?.slice(0,8)??"—"}</strong></article>
            </div>
            {row.reviewReason&&<p><b>Review reason:</b> {row.reviewReason}</p>}
            {row.paymentReference&&<p><b>External payment reference:</b> {row.paymentReference} · {row.paidAt?new Date(row.paidAt).toLocaleString("en-IN"):""}</p>}
            {row.status==="pending_review"&&<div style={{borderTop:"1px solid var(--admin-border,#ddd)",paddingTop:"14px",marginTop:"14px"}}>
              <label style={{display:"block",marginBottom:"8px"}}>Decision reason<textarea rows={3} value={reasons[row.id]??""} onChange={e=>setReasons(v=>({...v,[row.id]:e.target.value}))} placeholder="Approval/rejection ka reason..." /></label>
              <div style={{display:"flex",gap:"8px",flexWrap:"wrap"}}>
                <button className="admin-table-action" disabled={busy===row.id} onClick={()=>void review(row,"approve")}>Approve</button>
                <button className="admin-table-action" disabled={busy===row.id} onClick={()=>void review(row,"reject")}>Reject and release entries</button>
              </div>
            </div>}
            {row.status==="approved"&&<div style={{borderTop:"1px solid var(--admin-border,#ddd)",paddingTop:"14px",marginTop:"14px"}}>
              <label style={{display:"block",marginBottom:"8px"}}>External bank transfer reference / UTR<input value={references[row.id]??""} onChange={e=>setReferences(v=>({...v,[row.id]:e.target.value}))} placeholder="Enter completed bank transfer UTR" /></label>
              <button className="admin-table-action" disabled={busy===row.id} onClick={()=>void recordPayment(row)}>Record completed payment</button>
            </div>}
            {row.status==="paid"&&<small>Paid record locked. It cannot be edited through this workflow.</small>}
          </article>)}
        </div>
      </section>
      <p className="admin-muted">This workflow records settlement decisions and externally completed payments. It does not initiate bank transfers, generate earning amounts, or override policy-pending entries.</p>
    </section>
  </main>;
}
