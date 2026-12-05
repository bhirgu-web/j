"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
type Profile = { id: string; phone_e164: string; display_name: string; full_name: string | null; preferred_language: "hi" | "en"; date_of_birth: string | null };
export default function CustomerAccountPage() {
  const router = useRouter();
  const [profile,setProfile] = useState<Profile | null>(null);
  const [name,setName] = useState("");
  const [language,setLanguage] = useState<"hi"|"en">("hi");
  const [dob,setDob] = useState("");
  const [busy,setBusy] = useState(true);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  useEffect(() => { fetch("/api/customer/profile").then(async r => { const d=await r.json(); if(!r.ok) throw new Error(d.message||"लॉगिन आवश्यक है।"); setProfile(d); setName(d.full_name||""); setLanguage(d.preferred_language||"hi"); setDob(d.date_of_birth ? String(d.date_of_birth).slice(0,10) : ""); }).catch(() => router.replace("/login")).finally(() => setBusy(false)); },[router]);
  async function save(event: React.FormEvent) { event.preventDefault(); setBusy(true); setError(""); setMessage(""); try { const r=await fetch("/api/customer/profile",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({fullName:name,preferredLanguage:language,dateOfBirth:dob||null})}); const d=await r.json(); if(!r.ok) throw new Error(d.message||"प्रोफ़ाइल सेव नहीं हुई।"); setMessage("आपकी प्रोफ़ाइल अपडेट हो गई है।"); } catch(e) { setError(e instanceof Error?e.message:"त्रुटि हुई।"); } finally { setBusy(false); } }
  async function logout() { await fetch("/api/customer/auth/logout",{method:"POST"}); router.replace("/"); router.refresh(); }
  if (busy && !profile) return <main className="customer-account-page"><p>आपकी जानकारी लोड हो रही है…</p></main>;
  if (!profile) return null;
  return <main className="customer-account-page"><header className="customer-account-header"><a href="/" className="customer-auth-brand"><span>ॐ</span><strong>कर्म फल ज्योतिष</strong></a><button onClick={logout}>लॉगआउट</button></header><section className="customer-account-card"><p className="customer-auth-eyebrow">ग्राहक खाता</p><h1>आपकी प्रोफ़ाइल</h1><p className="customer-account-phone">सत्यापित मोबाइल: {profile.phone_e164}</p><form className="customer-auth-form" onSubmit={save}><label htmlFor="profile-name">पूरा नाम</label><input id="profile-name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} required/><label htmlFor="profile-language">भाषा</label><select id="profile-language" value={language} onChange={e=>setLanguage(e.target.value as "hi"|"en")}><option value="hi">हिन्दी</option><option value="en">English</option></select><label htmlFor="profile-dob">जन्म तिथि (वैकल्पिक)</label><input id="profile-dob" type="date" value={dob} onChange={e=>setDob(e.target.value)}/><button disabled={busy}>{busy?"सेव हो रहा है…":"प्रोफ़ाइल सेव करें"}</button></form>{message&&<p className="customer-auth-success">{message}</p>}{error&&<p className="customer-auth-error">{error}</p>}</section></main>;
}
