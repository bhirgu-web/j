"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";

type CaseRow={id:string;status:string;requested_amount_paise:number;reason:string;evidence_reference:string;funding_linkage_evidence:string;created_at:string;customer_name:string;customer_phone:string|null;payment_id:string;original_provider:string;original_provider_order_id:string;original_provider_payment_id:string;consultation_transaction_id:string;booking_id:string};
const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(paise)/100);

export default function AdminExceptionalRefundsPage(){
 const router=useRouter();
 const [rows,setRows]=useState<CaseRow[]>([]);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 async function api(path:string,init:RequestInit={}){
  const response=await fetch("/api/admin"+path,{...init,headers:{"Content-Type":"application/json",...(init.headers??{})}});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){router.replace("/login");throw new Error("Admin session expired.");}
  if(!response.ok)throw new Error(data.message??"Request failed.");
  return data;
 }
 async function load(){
  setError("");
  try{setRows(await api("/refund-review-cases/admin-queue"));}
  catch(e){setError(e instanceof Error?e.message:"Claims load नहीं हुए।");}
 }
 useEffect(()=>{void load();},[]);
 async function escalate(row:CaseRow){
  setBusy(row.id);setError("");setNotice("");
  try{
   await api(`/refund-review-cases/${row.id}/escalate`,{method:"POST",body:"{}"});
   setNotice("Claim Super Admin review queue में भेज दिया गया।");await load();
  }catch(e){setError(e instanceof Error?e.message:"Claim escalate नहीं हुआ।");}
  finally{setBusy("");}
 }
 return <main className="admin-shell">
  <aside className="admin-sidebar">
   <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>CONTROL PANEL</small></span></a>
   <div className="admin-side-label">WORKSPACE</div>
   <a href="/">▦　Overview</a><a href="/pandits">♙　Pandit Verification</a>
   <a className="admin-side-active" href="/exceptional-refunds">₹　Exceptional Refund Claims</a>
   <div className="admin-sidebar-bottom"><span>Financial review</span><strong>Admin escalation</strong><small>Final decision: Super Admin only</small></div>
  </aside>
  <section className="admin-main">
   <header className="admin-topbar"><div><span className="admin-eyebrow">CUSTOMER CLAIM INTAKE</span><h1>Exceptional Refund Claims</h1></div><button className="admin-ghost" onClick={()=>void load()}>Refresh</button></header>
   <div className="admin-welcome"><div><span className="admin-eyebrow">ADMIN REVIEW</span><h2>पहले evidence जाँचें, फिर Super Admin को भेजें।</h2><p>ये उपयोग हो चुकी non-tangible consultation services के exceptional claims हैं। Admin केवल review करके escalate कर सकता है; refund approve नहीं कर सकता।</p></div><span className="admin-welcome-symbol">₹</span></div>
   {error&&<p className="admin-error admin-alert">{error}</p>}{notice&&<p className="admin-success">{notice}</p>}
   <section className="admin-panel">
    <div className="admin-panel-heading"><div><span className="admin-eyebrow">PENDING ADMIN REVIEW</span><h2>Submitted claims ({rows.length})</h2></div></div>
    {!rows.length&&!error&&<p className="admin-muted">अभी कोई नया claim नहीं है।</p>}
    {rows.map(row=><article key={row.id} style={{padding:"20px",border:"1px solid var(--admin-border,#ddd)",borderRadius:"12px",marginBottom:"14px"}}>
     <div style={{display:"flex",justifyContent:"space-between",gap:"12px",flexWrap:"wrap"}}><strong>{row.customer_name} · {money(row.requested_amount_paise)}</strong><span className="admin-role-pill">Submitted</span></div>
     <p><b>Customer:</b> {row.customer_phone??"Phone unavailable"}</p>
     <p><b>Reason:</b> {row.reason}</p><p><b>Evidence:</b> {row.evidence_reference}</p>
     <p><b>Funding linkage:</b> {row.funding_linkage_evidence}</p>
     <p><b>Original gateway:</b> {row.original_provider} · {row.original_provider_order_id} · {row.original_provider_payment_id}</p>
     <p><b>Payment / consultation booking / ledger:</b> {row.payment_id} / {row.booking_id} / {row.consultation_transaction_id}</p>
     <small>Claim {row.id} · {new Date(row.created_at).toLocaleString("hi-IN")}</small>
     <div style={{marginTop:"16px"}}><button className="admin-table-action" disabled={busy===row.id} onClick={()=>void escalate(row)}>{busy===row.id?"Sending…":"Escalate to Super Admin"}</button></div>
    </article>)}
   </section>
  </section>
 </main>;
}
