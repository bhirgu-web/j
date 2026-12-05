"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function ChangePasswordPage() {
  const router=useRouter();
  const [currentPassword,setCurrent]=useState("");
  const [newPassword,setNew]=useState("");
  const [confirm,setConfirm]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError("");
    if(newPassword!==confirm){setError("नया पासवर्ड और पुष्टि मेल नहीं खाते।");return;}
    if(newPassword.length<12){setError("नया पासवर्ड कम से कम 12 अक्षरों का होना चाहिए।");return;}
    const token=sessionStorage.getItem("kpfj_admin_token");
    if(!token){router.replace("/admin/login");return;}
    setBusy(true);
    try {
      const response=await fetch(`${API}/admin/auth/change-password`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({currentPassword,newPassword})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.message??"पासवर्ड नहीं बदला जा सका।");
      sessionStorage.removeItem("kpfj_admin_token");sessionStorage.removeItem("kpfj_admin_user");
      router.replace("/admin/login");
    } catch(err){setError(err instanceof Error?err.message:"समस्या आई।");}
    finally{setBusy(false);}
  }
  return <main className="admin-auth-page"><section className="admin-auth-card">
    <p className="admin-eyebrow">Account Security</p><h1>पासवर्ड बदलें</h1>
    <p className="admin-muted">पहले लॉगिन के बाद सुरक्षा के लिए नया निजी पासवर्ड सेट करें। कम से कम 12 अक्षर रखें।</p>
    <form className="admin-form" onSubmit={submit}>
      <label>वर्तमान पासवर्ड<input type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrent(e.target.value)} required /></label>
      <label>नया पासवर्ड<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNew(e.target.value)} minLength={12} required /></label>
      <label>नए पासवर्ड की पुष्टि<input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={12} required /></label>
      {error&&<p className="admin-error" role="alert">{error}</p>}
      <button disabled={busy}>{busy?"सहेजा जा रहा है…":"पासवर्ड अपडेट करें"}</button>
    </form>
  </section></main>;
}
