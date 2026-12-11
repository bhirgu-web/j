"use client";
import { FormEvent,useCallback,useEffect,useState } from "react";
import { useRouter } from "next/navigation";

type Option={id:string;name?:string;publicName?:string;slug?:string;isPublished?:boolean;status?:string};
type Rate={id:string;serviceId:string;panditProfileId:string|null;consultationMode:"video"|"audio"|"chat";pricingMethod:"per_minute"|"fixed_duration";pricePaise:number;priceRupees:number;fixedDurationMinutes:number|null;maxSlotDurationMinutes:number|null;isActive:boolean};
const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(paise/100);

export default function ConsultationRatesPage(){
 const router=useRouter();
 const [services,setServices]=useState<Option[]>([]);
 const [pandits,setPandits]=useState<Option[]>([]);
 const [rates,setRates]=useState<Rate[]>([]);
 const [serviceId,setServiceId]=useState("");
 const [panditProfileId,setPanditProfileId]=useState("");
 const [mode,setMode]=useState<"video"|"audio"|"chat">("video");
 const [method,setMethod]=useState<"per_minute"|"fixed_duration">("per_minute");
 const [price,setPrice]=useState("");
 const [duration,setDuration]=useState("");
 const [maxSlotDuration,setMaxSlotDuration]=useState("");
 const [active,setActive]=useState(false);
 const [editing,setEditing]=useState("");
 const [loading,setLoading]=useState(true);
 const [working,setWorking]=useState("");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 const api=useCallback(async(path:string,init:RequestInit={})=>{
  const response=await fetch("/api/admin"+path,{...init,headers:{"Content-Type":"application/json",...(init.headers??{})}});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){router.replace("/login");throw new Error("Admin session समाप्त हुई।");}
  if(!response.ok)throw new Error(data.message??"अनुरोध पूरा नहीं हुआ।");
  return data;
 },[router]);

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const me=await api("/auth/me");
   if(me.must_change_password){router.replace("/change-password");return;}
   if(!(me.roles??[]).some((r:string)=>["super_admin","admin","finance"].includes(r)))throw new Error("Consultation pricing manage करने की अनुमति नहीं है।");
   const [options,items]=await Promise.all([api("/consultation-inr-rates/options"),api("/consultation-inr-rates")]);
   setServices(options.services??[]);setPandits(options.pandits??[]);setRates(items??[]);
  }catch(e){setError(e instanceof Error?e.message:"Pricing data लोड नहीं हुआ।");}
  finally{setLoading(false);}
 },[api,router]);
 useEffect(()=>{void load();},[load]);

 function reset(){setEditing("");setServiceId("");setPanditProfileId("");setMode("video");setMethod("per_minute");setPrice("");setDuration("");setMaxSlotDuration("");setActive(false);}
 function edit(r:Rate){setEditing(r.id);setServiceId(r.serviceId);setPanditProfileId(r.panditProfileId??"");setMode(r.consultationMode);setMethod(r.pricingMethod);setPrice(r.priceRupees.toFixed(2));setDuration(r.fixedDurationMinutes===null?"":String(r.fixedDurationMinutes));setMaxSlotDuration(r.maxSlotDurationMinutes===null?"":String(r.maxSlotDurationMinutes));setActive(r.isActive);}

 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setWorking("save");setError("");setNotice("");
  try{
   const rupees=Number(price);
   if(!Number.isFinite(rupees)||rupees<=0||!Number.isSafeInteger(Math.round(rupees*100)))throw new Error("सही INR price दर्ज करें।");
   const maxMinutes=maxSlotDuration.trim()===""?null:Number(maxSlotDuration);
   if(method==="per_minute"&&maxMinutes!==null&&(!Number.isSafeInteger(maxMinutes)||maxMinutes<1||maxMinutes>1440))throw new Error("Maximum slot duration 1 से 1440 whole minutes के बीच होनी चाहिए।");
   if(method==="per_minute"&&active&&maxMinutes===null)throw new Error("Active scheduled per-minute rate के लिए maximum slot duration आवश्यक है।");
   const body={serviceId,panditProfileId:panditProfileId||null,consultationMode:mode,pricingMethod:method,pricePaise:Math.round(rupees*100),fixedDurationMinutes:method==="fixed_duration"?Number(duration):null,maxSlotDurationMinutes:method==="per_minute"?maxMinutes:null,isActive:active};
   await api(editing?"/consultation-inr-rates/"+editing:"/consultation-inr-rates",{method:editing?"PATCH":"POST",body:JSON.stringify(body)});
   setNotice(editing?"Consultation price अपडेट हुई।":"Consultation price बनाई गई।");reset();await load();
  }catch(e){setError(e instanceof Error?e.message:"Price सेव नहीं हुई।");}
  finally{setWorking("");}
 }
 async function toggle(r:Rate){
  setWorking(r.id);setError("");setNotice("");
  try{await api("/consultation-inr-rates/"+r.id,{method:"PATCH",body:JSON.stringify({isActive:!r.isActive,maxSlotDurationMinutes:r.maxSlotDurationMinutes})});setNotice(r.isActive?"Rate inactive की गई।":"Rate active की गई।");await load();}
  catch(e){setError(e instanceof Error?e.message:"Rate status अपडेट नहीं हुआ।");}
  finally{setWorking("");}
 }
 const serviceName=(id:string)=>services.find(x=>x.id===id)?.name??"Unknown service";
 const panditName=(id:string|null)=>id?pandits.find(x=>x.id===id)?.publicName??"Specific Pandit":"Default rate";

 return <main style={{maxWidth:1150,margin:"0 auto",padding:"28px 18px",color:"#29232b"}}>
  <header style={{display:"flex",gap:14,alignItems:"center",flexWrap:"wrap"}}>
   <div><div style={{letterSpacing:2,fontSize:12,color:"#8a6a35"}}>KARMA PHAL JYOTISH · ADMIN</div><h1 style={{margin:"6px 0"}}>INR Consultation Pricing</h1></div>
   <a href="/" style={{marginLeft:"auto"}}>← Dashboard</a><button type="button" onClick={()=>void load()} disabled={loading}>Refresh</button>
  </header>
  <p style={{color:"#756b75"}}>हर service और consultation mode के लिए रुपये में price तय करें। Pandit override वैकल्पिक है; खाली रखने पर service का default rate रहेगा। Booking पर price/method/duration snapshot सुरक्षित होना चाहिए।</p>
  {error&&<p role="alert" style={{padding:12,background:"#fff0ef",color:"#9c2929"}}>{error}</p>}
  {notice&&<p role="status" style={{padding:12,background:"#edf8ef",color:"#236b35"}}>{notice}</p>}
  <section style={{border:"1px solid #e8dfd4",borderRadius:12,padding:18,marginTop:20}}>
   <h2 style={{marginTop:0}}>{editing?"Edit consultation price":"Create consultation price"}</h2>
   {services.length===0&&!loading&&<p>पहले CMS में consultation service बनाएं।</p>}
   <form onSubmit={save} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:14}}>
    <label style={{display:"grid",gap:6}}>Service<select value={serviceId} onChange={e=>setServiceId(e.target.value)} required><option value="">Select service</option>{services.map(s=><option key={s.id} value={s.id}>{s.name}{s.isPublished?"":" (Draft)"}</option>)}</select></label>
    <label style={{display:"grid",gap:6}}>Pandit override (optional)<select value={panditProfileId} onChange={e=>setPanditProfileId(e.target.value)}><option value="">Default for service</option>{pandits.map(p=><option key={p.id} value={p.id}>{p.publicName}</option>)}</select></label>
    <label style={{display:"grid",gap:6}}>Consultation mode<select value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="video">Video</option><option value="audio">Audio</option><option value="chat">Chat</option></select></label>
    <label style={{display:"grid",gap:6}}>Pricing method<select value={method} onChange={e=>setMethod(e.target.value as typeof method)}><option value="per_minute">Per minute</option><option value="fixed_duration">Fixed price + duration</option></select></label>
    <label style={{display:"grid",gap:6}}>{method==="per_minute"?"Price per minute (₹)":"Fixed consultation price (₹)"}<input type="number" min="0.01" step="0.01" inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)} required/></label>
    {method==="per_minute"&&<label style={{display:"grid",gap:6}}>Maximum reserved slot (minutes)<input type="number" min="1" max="1440" step="1" value={maxSlotDuration} onChange={e=>setMaxSlotDuration(e.target.value)} placeholder="Admin must configure"/><small>Scheduled booking के लिए जरूरी। खाली रखने पर rate active नहीं किया जा सकता।</small></label>}
    {method==="fixed_duration"&&<label style={{display:"grid",gap:6}}>Duration (minutes)<input type="number" min="1" max="1440" step="1" value={duration} onChange={e=>setDuration(e.target.value)} required/></label>}
    {!editing&&<label style={{display:"flex",gap:8,alignItems:"center"}}><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/> Create as active</label>}
    <div style={{display:"flex",gap:8,alignItems:"center"}}><button disabled={working==="save"||services.length===0}>{working==="save"?"Saving…":editing?"Save changes":"＋ Create price"}</button>{editing&&<button type="button" onClick={reset}>Cancel</button>}</div>
   </form>
  </section>
  <section style={{border:"1px solid #e8dfd4",borderRadius:12,padding:18,marginTop:20}}>
   <h2 style={{marginTop:0}}>Configured prices</h2>
   {loading?<p>Loading…</p>:rates.length===0?<p>अभी कोई INR consultation price configured नहीं है।</p>:<div style={{display:"grid",gap:10}}>
    {rates.map(r=><article key={r.id} style={{display:"flex",gap:14,alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",border:"1px solid #eee",borderRadius:10,padding:14}}>
     <div><strong>{serviceName(r.serviceId)}</strong><div style={{fontSize:13,color:"#756b75"}}>{r.consultationMode.toUpperCase()} · {panditName(r.panditProfileId)}</div><div>{r.pricingMethod==="per_minute"?money(r.pricePaise)+" / minute · max slot "+(r.maxSlotDurationMinutes??"not configured")+" min":money(r.pricePaise)+" / "+r.fixedDurationMinutes+" minutes"}</div></div>
     <span style={{color:r.isActive?"#236b35":"#8b5c25"}}>{r.isActive?"Active":"Inactive"}</span>
     <div style={{display:"flex",gap:8}}><button type="button" onClick={()=>edit(r)}>Edit</button><button type="button" disabled={!!working} onClick={()=>void toggle(r)}>{working===r.id?"Saving…":r.isActive?"Deactivate":"Activate"}</button></div>
    </article>)}
   </div>}
  </section>
  <p style={{marginTop:18,padding:12,background:"#fff8e8",borderRadius:8,color:"#6e5728"}}>यह Admin pricing configuration है; अभी customer booking, wallet debit, fixed-duration upfront collection और live call entitlement इससे connected नहीं हैं। Pricing activate करने से consultation billing अपने-आप live नहीं होती।</p>
 </main>;
}
