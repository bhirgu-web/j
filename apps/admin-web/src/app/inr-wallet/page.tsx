"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type PackageRow = {
  id:string; code:string; displayName:string; description:string|null;
  amountPaise:number; amountRupees:number; currency:string; isActive:boolean;
};

const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(paise/100);

export default function InrWalletAdminPage(){
  const router=useRouter();
  const [items,setItems]=useState<PackageRow[]>([]);
  const [code,setCode]=useState("");
  const [name,setName]=useState("");
  const [description,setDescription]=useState("");
  const [amount,setAmount]=useState("");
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
      if(!(me.roles??[]).some((r:string)=>["super_admin","admin","finance"].includes(r)))throw new Error("INR Wallet packages manage करने की अनुमति नहीं है।");
      setItems(await api("/inr-wallet/packages"));
    }catch(e){setError(e instanceof Error?e.message:"Packages लोड नहीं हुए।");}
    finally{setLoading(false);}
  },[api,router]);
  useEffect(()=>{void load();},[load]);

  function reset(){setEditing("");setCode("");setName("");setDescription("");setAmount("");setActive(false);}
  function edit(item:PackageRow){setEditing(item.id);setCode(item.code);setName(item.displayName);setDescription(item.description??"");setAmount(item.amountRupees.toFixed(2));setActive(item.isActive);}

  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setWorking("save");setError("");setNotice("");
    try{
      const rupees=Number(amount);
      if(!Number.isFinite(rupees)||rupees<=0||!Number.isSafeInteger(Math.round(rupees*100)))throw new Error("सही INR राशि दर्ज करें।");
      const body={...(editing?{}:{code}),displayName:name,description,amountPaise:Math.round(rupees*100),...(editing?{}:{isActive:active})};
      await api(editing?"/inr-wallet/packages/"+editing:"/inr-wallet/packages",{method:editing?"PATCH":"POST",body:JSON.stringify(body)});
      setNotice(editing?"Recharge package अपडेट हुआ।":"Recharge package बनाया गया।");reset();await load();
    }catch(e){setError(e instanceof Error?e.message:"Package सेव नहीं हुआ।");}
    finally{setWorking("");}
  }

  async function toggle(item:PackageRow){
    setWorking(item.id);setError("");setNotice("");
    try{await api("/inr-wallet/packages/"+item.id,{method:"PATCH",body:JSON.stringify({isActive:!item.isActive})});setNotice(item.isActive?"Package inactive किया गया।":"Package active किया गया।");await load();}
    catch(e){setError(e instanceof Error?e.message:"Package status अपडेट नहीं हुआ।");}
    finally{setWorking("");}
  }

  return <main style={{maxWidth:1100,margin:"0 auto",padding:"28px 18px",color:"#29232b"}}>
    <header style={{display:"flex",gap:14,alignItems:"center",flexWrap:"wrap"}}>
      <div><div style={{letterSpacing:2,fontSize:12,color:"#8a6a35"}}>KARMA PHAL JYOTISH · ADMIN</div><h1 style={{margin:"6px 0"}}>INR Wallet Recharge Packages</h1></div>
      <a href="/" style={{marginLeft:"auto"}}>← Dashboard</a><button type="button" onClick={()=>void load()} disabled={loading}>Refresh</button>
    </header>
    <p style={{color:"#756b75"}}>यहाँ केवल रुपये में recharge package बनाएँ। कीमत integer paise में store होती है; पुराने coin packages और historical records को यह screen नहीं बदलती।</p>
    {error&&<p role="alert" style={{padding:12,background:"#fff0ef",color:"#9c2929"}}>{error}</p>}
    {notice&&<p role="status" style={{padding:12,background:"#edf8ef",color:"#236b35"}}>{notice}</p>}
    <section style={{border:"1px solid #e8dfd4",borderRadius:12,padding:18,marginTop:20}}>
      <h2 style={{marginTop:0}}>{editing?"Edit recharge package":"Create recharge package"}</h2>
      <form onSubmit={save} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:14}}>
        <label style={{display:"grid",gap:6}}>Package code<input value={code} onChange={e=>setCode(e.target.value)} placeholder="starter-100" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60} disabled={!!editing} required={!editing}/></label>
        <label style={{display:"grid",gap:6}}>Display name<input value={name} onChange={e=>setName(e.target.value)} maxLength={100} required/></label>
        <label style={{display:"grid",gap:6}}>Recharge amount (₹)<input type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required/></label>
        <label style={{display:"grid",gap:6,gridColumn:"1/-1"}}>Description (optional)<input value={description} onChange={e=>setDescription(e.target.value)} maxLength={500}/></label>
        {!editing&&<label style={{display:"flex",gap:8,alignItems:"center"}}><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/> Create as active</label>}
        <div style={{display:"flex",gap:8,alignItems:"center"}}><button disabled={working==="save"}>{working==="save"?"Saving…":editing?"Save changes":"＋ Create package"}</button>{editing&&<button type="button" onClick={reset}>Cancel</button>}</div>
      </form>
    </section>
    <section style={{border:"1px solid #e8dfd4",borderRadius:12,padding:18,marginTop:20}}>
      <h2 style={{marginTop:0}}>Recharge packages</h2>
      {loading?<p>Loading…</p>:items.length===0?<p>अभी कोई package नहीं है। पहले ऊपर से package बनाएँ।</p>:<div style={{display:"grid",gap:10}}>
        {items.map(item=><article key={item.id} style={{display:"flex",gap:14,alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",border:"1px solid #eee",borderRadius:10,padding:14}}>
          <div><strong>{item.displayName}</strong><div style={{color:"#756b75",fontSize:13}}>{item.code} · {money(item.amountPaise)} · INR</div>{item.description&&<small>{item.description}</small>}</div>
          <span style={{color:item.isActive?"#236b35":"#8b5c25"}}>{item.isActive?"Active":"Inactive"}</span>
          <div style={{display:"flex",gap:8}}><button type="button" onClick={()=>edit(item)}>Edit</button><button type="button" disabled={!!working} onClick={()=>void toggle(item)}>{working===item.id?"Saving…":item.isActive?"Deactivate":"Activate"}</button></div>
        </article>)}
      </div>}
    </section>
    <p style={{marginTop:18,padding:12,background:"#fff8e8",borderRadius:8,color:"#6e5728"}}>Package activate करने से customer recharge उपलब्ध हो सकता है, लेकिन payment gateway credentials और webhook verification configure हुए बिना production payment live नहीं होगी।</p>
  </main>;
}
