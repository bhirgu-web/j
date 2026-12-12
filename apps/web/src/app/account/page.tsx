"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
type Profile = { id: string; phone_e164: string; display_name: string; full_name: string | null; preferred_language: "hi" | "en"; date_of_birth: string | null };
type Address = { id:string; label:string; recipient_name:string; phone_e164:string; address_line1:string; address_line2:string|null; landmark:string|null; state:string; district:string|null; city:string; pin_code:string; is_default:boolean };
const emptyAddress = { label:"घर", recipientName:"", phoneNumber:"", addressLine1:"", addressLine2:"", landmark:"", state:"", district:"", city:"", pinCode:"", isDefault:true };
export default function CustomerAccountPage() {
  const router = useRouter();
  const [profile,setProfile] = useState<Profile | null>(null);
  const [addresses,setAddresses] = useState<Address[]>([]);
  const [address,setAddress] = useState(emptyAddress);
  const [name,setName] = useState("");
  const [language,setLanguage] = useState<"hi"|"en">("hi");
  const [dob,setDob] = useState("");
  const [busy,setBusy] = useState(true);
  const [savingAddress,setSavingAddress] = useState(false);
  const [editingAddressId,setEditingAddressId] = useState<string | null>(null);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  async function loadAddresses() {
    const response = await fetch("/api/customer/addresses");
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "पते लोड नहीं हुए।");
    setAddresses(data);
  }
  useEffect(() => {
    Promise.all([
      fetch("/api/customer/profile").then(async response => {
        const data=await response.json();
        if(!response.ok) throw new Error(data.message||"लॉगिन आवश्यक है।");
        setProfile(data); setName(data.full_name||""); setLanguage(data.preferred_language||"hi");
        setDob(data.date_of_birth ? String(data.date_of_birth).slice(0,10) : "");
      }),
      loadAddresses()
    ]).catch((e) => setError(e instanceof Error ? e.message : "खाता लोड नहीं हो पाया। कृपया पुनः प्रयास करें।")).finally(() => setBusy(false));
  },[router]);
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response=await fetch("/api/customer/profile",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({fullName:name,preferredLanguage:language,dateOfBirth:dob||null})});
      const data=await response.json(); if(!response.ok) throw new Error(data.message||"प्रोफ़ाइल सेव नहीं हुई।");
      setMessage("आपकी प्रोफ़ाइल अपडेट हो गई है।");
    } catch(e) { setError(e instanceof Error?e.message:"त्रुटि हुई।"); }
    finally { setBusy(false); }
  }
  function editAddress(item: Address) {
    setEditingAddressId(item.id);
    setAddress({
      label: item.label, recipientName: item.recipient_name, phoneNumber: item.phone_e164.replace(/^\+91/, ""),
      addressLine1: item.address_line1, addressLine2: item.address_line2 || "", landmark: item.landmark || "",
      state: item.state, district: item.district || "", city: item.city, pinCode: item.pin_code, isDefault: item.is_default,
    });
    setError(""); setMessage("");
  }
  function cancelAddressEdit() { setEditingAddressId(null); setAddress(emptyAddress); }
  async function addAddress(event: FormEvent) {
    event.preventDefault(); setSavingAddress(true); setError(""); setMessage("");
    try {
      const response=await fetch(editingAddressId ? "/api/customer/addresses/"+encodeURIComponent(editingAddressId) : "/api/customer/addresses",{
        method: editingAddressId ? "PATCH" : "POST", headers:{"content-type":"application/json"}, body:JSON.stringify(address)
      });
      const data=await response.json().catch(()=>({message:"पता सेव नहीं हुआ।"}));
      if(!response.ok) throw new Error(data.message||"पता सेव नहीं हुआ।");
      setAddress(emptyAddress); setEditingAddressId(null); await loadAddresses();
      setMessage(editingAddressId ? "पता अपडेट हो गया है।" : "पता सेव हो गया है।");
    } catch(e) { setError(e instanceof Error?e.message:"पता सेव नहीं हुआ।"); }
    finally { setSavingAddress(false); }
  }
  async function removeAddress(id:string) {
    setError(""); setMessage("");
    try {
      const response=await fetch("/api/customer/addresses/"+encodeURIComponent(id),{method:"DELETE"});
      const data=await response.json().catch(()=>({message:"पता हटाया नहीं गया।"}));
      if(!response.ok) throw new Error(data.message||"पता हटाया नहीं गया।");
      if(editingAddressId===id) cancelAddressEdit();
      await loadAddresses(); setMessage("पता हटा दिया गया है।");
    } catch(e) { setError(e instanceof Error?e.message:"पता हटाया नहीं गया।"); }
  }
  async function makeDefault(item:Address) {
    setError(""); setMessage("");
    const body={label:item.label,recipientName:item.recipient_name,phoneNumber:item.phone_e164,addressLine1:item.address_line1,addressLine2:item.address_line2||"",landmark:item.landmark||"",state:item.state,district:item.district||"",city:item.city,pinCode:item.pin_code,isDefault:true};
    try {
      const response=await fetch("/api/customer/addresses/"+encodeURIComponent(item.id),{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
      const data=await response.json().catch(()=>({message:"डिफ़ॉल्ट पता अपडेट नहीं हुआ।"}));
      if(!response.ok) throw new Error(data.message||"डिफ़ॉल्ट पता अपडेट नहीं हुआ।");
      await loadAddresses(); setMessage("डिफ़ॉल्ट पता अपडेट हो गया है।");
    } catch(e) { setError(e instanceof Error?e.message:"डिफ़ॉल्ट पता अपडेट नहीं हुआ।"); }
  }
  async function logout() { try { const response=await fetch("/api/customer/auth/logout",{method:"POST"}); if(!response.ok) { router.replace("/login?logout=server-pending"); router.refresh(); return; } router.replace("/"); router.refresh(); } catch { router.replace("/login?logout=server-pending"); router.refresh(); } }
  if (busy && !profile) return <main className="customer-account-page"><p>आपकी जानकारी लोड हो रही है…</p></main>;
  if (!profile) return <main className="customer-account-page"><section className="customer-account-card"><h1>खाता उपलब्ध नहीं है</h1><p className="customer-auth-error" role="alert">{error || "कृपया लॉगिन करें।"}</p><a className="customer-back-link" href="/login">मोबाइल OTP से लॉगिन करें</a></section></main>;
  return <main className="customer-account-page">
    <header className="customer-account-header"><a href="/" className="customer-auth-brand"><span>ॐ</span><strong>कर्म फल ज्योतिष</strong></a><nav aria-label="खाता नेविगेशन"><a href="/account/consents">Kundli और सेवा अनुमतियाँ</a></nav><button onClick={logout}>लॉगआउट</button></header>
    <section className="customer-account-card"><p className="customer-auth-eyebrow">ग्राहक खाता</p><h1>आपकी प्रोफ़ाइल</h1><p className="customer-account-phone">सत्यापित मोबाइल: {profile.phone_e164}</p>
      <form className="customer-auth-form" onSubmit={save}><label htmlFor="profile-name">पूरा नाम</label><input id="profile-name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} required/><label htmlFor="profile-language">भाषा</label><select id="profile-language" value={language} onChange={e=>setLanguage(e.target.value as "hi"|"en")}><option value="hi">हिन्दी</option><option value="en">English</option></select><label htmlFor="profile-dob">जन्म तिथि (वैकल्पिक)</label><input id="profile-dob" type="date" value={dob} onChange={e=>setDob(e.target.value)}/><button disabled={busy}>{busy?"सेव हो रहा है…":"प्रोफ़ाइल सेव करें"}</button></form>
    </section>
    <section className="customer-address-section"><h2>आपके पते</h2><p>सेवा बुकिंग के लिए अपने पते सुरक्षित रखें।</p>
      {addresses.map(item=><article className="customer-address-card" key={item.id}><div><strong>{item.label} {item.is_default&&<span>डिफ़ॉल्ट</span>}</strong><p>{item.recipient_name} · {item.phone_e164}<br/>{item.address_line1}{item.address_line2?", "+item.address_line2:""}{item.landmark?", "+item.landmark:""}<br/>{item.city}, {item.district?item.district+", ":""}{item.state} - {item.pin_code}</p></div><div className="customer-address-actions"><button type="button" onClick={()=>editAddress(item)}>बदलें</button>{!item.is_default&&<button type="button" onClick={()=>makeDefault(item)}>डिफ़ॉल्ट बनाएँ</button>}<button type="button" onClick={()=>removeAddress(item.id)}>हटाएँ</button></div></article>)}
      <form className="customer-address-form" onSubmit={addAddress}><h3>{editingAddressId ? "पता बदलें" : "नया पता जोड़ें"}</h3><div className="customer-address-grid">
        <label>पते का नाम<input value={address.label} onChange={e=>setAddress({...address,label:e.target.value})} maxLength={40}/></label>
        <label>प्राप्तकर्ता का नाम<input value={address.recipientName} onChange={e=>setAddress({...address,recipientName:e.target.value})} required maxLength={100}/></label>
        <label>मोबाइल नंबर<input value={address.phoneNumber} onChange={e=>setAddress({...address,phoneNumber:e.target.value.replace(/[^0-9]/g,"").slice(0,10)})} required inputMode="numeric" maxLength={10}/></label>
        <label>मकान / गली / पता<input value={address.addressLine1} onChange={e=>setAddress({...address,addressLine1:e.target.value})} required maxLength={200}/></label>
        <label>पता (वैकल्पिक)<input value={address.addressLine2} onChange={e=>setAddress({...address,addressLine2:e.target.value})} maxLength={200}/></label>
        <label>नज़दीकी स्थान<input value={address.landmark} onChange={e=>setAddress({...address,landmark:e.target.value})} maxLength={120}/></label>
        <label>राज्य<input value={address.state} onChange={e=>setAddress({...address,state:e.target.value})} required maxLength={80}/></label>
        <label>ज़िला<input value={address.district} onChange={e=>setAddress({...address,district:e.target.value})} maxLength={80}/></label>
        <label>शहर<input value={address.city} onChange={e=>setAddress({...address,city:e.target.value})} required maxLength={80}/></label>
        <label>PIN कोड<input value={address.pinCode} onChange={e=>setAddress({...address,pinCode:e.target.value.replace(/[^0-9]/g,"").slice(0,6)})} required inputMode="numeric" maxLength={6}/></label>
      </div><label className="customer-default-check"><input type="checkbox" checked={address.isDefault} onChange={e=>setAddress({...address,isDefault:e.target.checked})}/> इसे डिफ़ॉल्ट पता बनाएँ</label><div className="customer-address-actions"><button disabled={savingAddress}>{savingAddress?"सेव हो रहा है…":editingAddressId?"बदलाव सेव करें":"पता सेव करें"}</button>{editingAddressId&&<button type="button" disabled={savingAddress} onClick={cancelAddressEdit}>रद्द करें</button>}</div></form>
    </section>
    {message&&<p className="customer-auth-success customer-feedback">{message}</p>}{error&&<p className="customer-auth-error customer-feedback">{error}</p>}
  </main>;
}
