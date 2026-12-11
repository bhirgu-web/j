"use client";
import { useCallback, useEffect, useState } from "react";

type Earning = { id:string; panditProfileId:string; panditName:string; bookingId:string; sessionId:string; currency:string; grossAmountPaise:string|null; panditAmountPaise:string|null; policyVersion:string|null; status:string; holdReason:string|null; createdAt:string };
type Batch = { id:string; batchNumber:string; panditProfileId:string; panditName:string; currency:string; amountPaise:string; status:string; preparedBy:string; approvedBy:string|null; paymentReference:string|null; reviewReason:string|null; lineCount:number };
const earningStatus:Record<string,string>={policy_pending:"नीति लंबित",eligible:"पात्र",held:"रोक",settled:"भुगतान दर्ज",reversed:"रिवर्सल"};
const batchStatus:Record<string,string>={draft:"ड्राफ्ट",pending_review:"समीक्षा बाकी",approved:"स्वीकृत",paid:"भुगतान दर्ज",rejected:"अस्वीकृत",reversed:"रिवर्सल"};
type EarningDetail = {
 entry:{id:string;bookingId:string;sessionId:string;bookingStatus:string;consultationMode:string|null;sessionStatus:string;stopReason:string|null;rateSnapshot:Record<string,unknown>|null;startedAt:string|null;endedAt:string|null;};
 coinDebits:{id:string;amountCoins:string;balanceAfter:string;createdAt:string}[];
 sessionEvents:{id:string;eventType:string;deliveryStatus:string;deliveryAttempts:number;createdAt:string;deliveredAt:string|null}[];
 reconciliationState:string;
};
const money=(v:string|null|undefined)=>v===null||v===undefined?"नीति लंबित":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(v)/100);
export default function FinanceAdminPage(){
 const [earnings,setEarnings]=useState<Earning[]>([]),[batches,setBatches]=useState<Batch[]>([]),[selected,setSelected]=useState<string[]>([]);
 const [busy,setBusy]=useState(true),[working,setWorking]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[paymentRefs,setPaymentRefs]=useState<Record<string,string>>({});
 const [detail,setDetail]=useState<EarningDetail|null>(null),[detailBusy,setDetailBusy]=useState(false);
 const load=useCallback(async()=>{
  setBusy(true);setError("");
  try{
   const [er,br]=await Promise.all([fetch("/api/admin/finance/earnings",{cache:"no-store"}),fetch("/api/admin/finance/settlements",{cache:"no-store"})]);
   const ed=await er.json(),bd=await br.json();
   if(er.status===401||br.status===401){window.location.href="/login";return;}
   if(!er.ok)throw new Error(ed.message??"Finance earnings access नहीं मिला।");
   if(!br.ok)throw new Error(bd.message??"Settlement list लोड नहीं हुई।");
   setEarnings(ed.items??[]);setBatches(bd.items??[]);
  }catch(e){setError(e instanceof Error?e.message:"Finance लोड नहीं हुआ।");}
  finally{setBusy(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 function toggle(id:string){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
 async function loadDetail(id:string){
  setDetailBusy(true);setError("");
  try{const r=await fetch("/api/admin/finance/earnings/"+id,{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.message??"Earning detail लोड नहीं हुआ।");setDetail(d);}
  catch(e){setError(e instanceof Error?e.message:"Earning detail लोड नहीं हुआ।");}
  finally{setDetailBusy(false);}
 }
 async function action(key:string,url:string,body?:unknown){
  setWorking(key);setError("");setNotice("");
  try{const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.message??"Action पूरा नहीं हुआ।");setNotice("कार्रवाई सफल हुई।");await load();}
  catch(e){setError(e instanceof Error?e.message:"Action पूरा नहीं हुआ।");}
  finally{setWorking("");}
 }
 async function createDraft(){
  const rows=earnings.filter(x=>selected.includes(x.id));
  if(!rows.length)return;
  if(rows.some(x=>x.panditProfileId!==rows[0].panditProfileId)){setError("एक draft में केवल एक Pandit की entries चुनें।");return;}
  await action("draft","/api/admin/finance/settlements",{panditProfileId:rows[0].panditProfileId,earningEntryIds:selected});
  setSelected([]);
 }
 return <main style={{maxWidth:1180,margin:"0 auto",padding:"28px 18px",color:"#29232b"}}>
  <header style={{display:"flex",alignItems:"center",gap:14,flexWrap:"wrap"}}><div><div style={{letterSpacing:2,fontSize:12,color:"#8a6a35"}}>KARMA PHAL JYOTISH · ADMIN</div><h1 style={{margin:"6px 0"}}>Pandit Finance</h1></div><a href="/finance/checker-audit">Settlement checker audit →</a><a href="/" style={{marginLeft:"auto"}}>← Dashboard</a><button onClick={()=>void load()} disabled={busy}>Refresh</button></header>
  <p style={{color:"#756b75"}}>Finance records, maker-checker approval और externally completed payment recording. यह module कोई bank transfer execute नहीं करता।</p>
  {error&&<p role="alert" style={{padding:12,background:"#fff0ef",color:"#9c2929"}}>{error}</p>}{notice&&<p role="status" style={{padding:12,background:"#edf8ef",color:"#236b35"}}>{notice}</p>}
  <section style={{border:"1px solid #e8dfd4",borderRadius:12,padding:16,marginTop:20}}>
   <h2 style={{marginTop:0}}>Earning ledger</h2><p style={{color:"#756b75",fontSize:14}}>केवल policy-approved और valued entries settlement के लिए चुनी जा सकती हैं।</p>
   {busy?<p>लोड हो रहा है…</p>:earnings.length===0?<p>अभी earning entries उपलब्ध नहीं हैं।</p>:<div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:720}}><thead><tr>{["चुनें","Pandit","Booking","Gross","Pandit amount","स्थिति"].map(x=><th key={x} align="left" style={{padding:9,borderBottom:"1px solid #ddd"}}>{x}</th>)}</tr></thead><tbody>{earnings.map(x=><tr key={x.id}><td style={{padding:9,borderBottom:"1px solid #eee"}}><input aria-label={"Select "+x.id} type="checkbox" disabled={x.status!=="eligible"||!x.panditAmountPaise||selected.some(id=>id!==x.id&&earnings.find(y=>y.id===id)?.panditProfileId!==x.panditProfileId)} checked={selected.includes(x.id)} onChange={()=>toggle(x.id)}/></td><td style={{padding:9,borderBottom:"1px solid #eee"}}>{x.panditName}<div><button type="button" onClick={()=>void loadDetail(x.id)} disabled={detailBusy} style={{fontSize:12,marginTop:4}}>Source details</button></div></td><td style={{padding:9,borderBottom:"1px solid #eee"}}>{x.bookingId.slice(0,8)}</td><td style={{padding:9,borderBottom:"1px solid #eee"}}>{money(x.grossAmountPaise)}</td><td style={{padding:9,borderBottom:"1px solid #eee"}}>{money(x.panditAmountPaise)}</td><td style={{padding:9,borderBottom:"1px solid #eee"}}>{earningStatus[x.status]??x.status}</td></tr>)}</tbody></table></div>}
   <button disabled={!selected.length||!!working} onClick={()=>void createDraft()} style={{marginTop:14}}>Selected entries से draft बनाएँ ({selected.length})</button>
   {detailBusy&&<p>Source detail लोड हो रहा है…</p>}
   {detail&&<article style={{marginTop:18,padding:14,border:"1px solid #dfd2c2",borderRadius:10,background:"#fffdf9"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><h3 style={{margin:"0 0 8px"}}>Consultation source review</h3><button type="button" onClick={()=>setDetail(null)}>Close</button></div>
    <p><strong>Reconciliation:</strong> {detail.reconciliationState==="review_required"?"Review required":"No open reconciliation flag"}</p>
    <p><strong>Booking / Session:</strong> {detail.entry.bookingStatus} / {detail.entry.sessionStatus} · {detail.entry.consultationMode??"mode unavailable"}</p>
    <p><strong>Stop reason:</strong> {detail.entry.stopReason??"Not recorded"}</p>
    <p><strong>Rate snapshot:</strong> <code>{JSON.stringify(detail.entry.rateSnapshot??{})}</code></p>
    <p><strong>Started:</strong> {detail.entry.startedAt?new Date(detail.entry.startedAt).toLocaleString("en-IN"):"—"} · <strong>Ended:</strong> {detail.entry.endedAt?new Date(detail.entry.endedAt).toLocaleString("en-IN"):"—"}</p>
    <h4>Consultation coin debits</h4>
    {detail.coinDebits.length?<ul>{detail.coinDebits.map(d=><li key={d.id}>{d.amountCoins} coins · balance {d.balanceAfter} · {new Date(d.createdAt).toLocaleString("en-IN")}</li>)}</ul>:<p>No consultation debit rows found.</p>}
    <h4>Session / reconciliation events</h4>
    {detail.sessionEvents.length?<ul>{detail.sessionEvents.map(e=><li key={e.id}>{e.eventType} · {e.deliveryStatus} · attempts {e.deliveryAttempts} · {new Date(e.createdAt).toLocaleString("en-IN")}</li>)}</ul>:<p>No session events found.</p>}
   </article>}
  </section>
  <section style={{border:"1px solid #e8dfd4",borderRadius:12,padding:16,marginTop:20}}>
   <h2 style={{marginTop:0}}>Settlement batches</h2>
   {busy?<p>लोड हो रहा है…</p>:batches.length===0?<p>अभी कोई settlement batch नहीं है।</p>:<div style={{display:"grid",gap:12}}>{batches.map(b=><article key={b.id} style={{border:"1px solid #eee",borderRadius:9,padding:14}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><strong>{b.batchNumber} · {b.panditName}</strong><strong>{money(b.amountPaise)}</strong></div>
    <p style={{margin:"8px 0",color:"#756b75"}}>{batchStatus[b.status]??b.status} · {b.lineCount} entries</p>
    {b.reviewReason&&<p>Reason: {b.reviewReason}</p>}{b.paymentReference&&<p>Payment reference: {b.paymentReference}</p>}
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
     {b.status==="draft"&&<button disabled={!!working} onClick={()=>void action(b.id,"/api/admin/finance/settlements/"+b.id+"/submit")}>Review के लिए भेजें</button>}
     {b.status==="pending_review"&&<><button disabled={!!working} onClick={()=>{const reason=window.prompt("Approval reason (required)");if(reason)void action(b.id,"/api/admin/finance/settlements/"+b.id+"/review",{decision:"approve",reason});}}>Approve</button><button disabled={!!working} onClick={()=>{const reason=window.prompt("Rejection reason (required)");if(reason)void action(b.id,"/api/admin/finance/settlements/"+b.id+"/review",{decision:"reject",reason});}}>Reject</button></>}
     {b.status==="approved"&&<><input aria-label="External payment reference" placeholder="External payment reference" value={paymentRefs[b.id]??""} onChange={e=>setPaymentRefs(v=>({...v,[b.id]:e.target.value}))}/><button disabled={!!working||!(paymentRefs[b.id]??"").trim()} onClick={()=>void action(b.id,"/api/admin/finance/settlements/"+b.id+"/record-payment",{paymentReference:paymentRefs[b.id]})}>Payment externally complete — record</button></>}
    </div>
   </article>)}</div>}
  </section>
  <p style={{marginTop:18,padding:12,background:"#fff8e8",borderRadius:8,color:"#6e5728"}}>Coin-to-INR valuation, Pandit share, commission और tax policy अनुमोदित होने तक earning entries policy_pending रहेंगी। यहाँ कोई amount अनुमान से नहीं बनाया जाता।</p>
 </main>;
}
